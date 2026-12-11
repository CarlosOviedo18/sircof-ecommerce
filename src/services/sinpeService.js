import pool from '../database.js';
import { getSinpeAccount } from './settingsService.js';
import { decrementStockForOrder, getOrderItemsWithSelections } from './orderItems.js';
import {
  sendOrderEmails,
  sendSinpeInstructionsEmail,
  sendSinpeReportedEmail,
  sendSinpeCancelledEmail,
} from './emailService.js';
import { SINPE_METHOD, SINPE_EXPIRATION_HOURS, formatSinpePhone } from '../shared/sinpe.js';

// Se muestra en el correo de instrucciones. El mismo texto vive en
// i18n (checkout.sinpe.verificationHours) para la página.
const VERIFICATION_HOURS = 'lunes a sábado, de 8 a.m. a 6 p.m.';

// Todas las consultas filtran por payment_method: estas funciones nunca
// deben tocar un pedido de Tilopay o PayPal.
const loadSinpeOrder = async (orderId) => {
  const [rows] = await pool.query(
    `SELECT o.*, u.name AS user_name, u.email AS user_email
     FROM orders o
     JOIN users u ON o.user_id = u.id
     WHERE o.id = ? AND o.payment_method = ?`,
    [orderId, SINPE_METHOD],
  );
  return rows[0] || null;
};

// Mismo formato que arma la confirmación de Tilopay, para reutilizar
// las plantillas de correo existentes.
const buildEmailData = async (order) => ({
  orderId: order.tilopay_reference,
  products: await getOrderItemsWithSelections(order.id),
  total: Number(order.total),
  subtotal: Number(order.subtotal),
  shippingCost: Number(order.shipping_cost),
  clientName: order.user_name,
  clientEmail: order.user_email,
  clientPhone: order.phone,
  address: order.address,
  city: order.city,
  state: order.state,
  postalCode: order.postal_code,
  country: order.country,
});

/**
 * Pedido creado: instrucciones de pago al cliente. A la empresa todavía no
 * se le avisa: no hay nada que buscar en el banco hasta que el cliente pague.
 * Un fallo de correo no deshace el pedido: el cliente igual ve las
 * instrucciones en pantalla.
 */
export const notifySinpeOrderCreated = async (orderId) => {
  try {
    const [order, account] = await Promise.all([loadSinpeOrder(orderId), getSinpeAccount()]);
    if (!order || !account) return;

    await sendSinpeInstructionsEmail({
      ...(await buildEmailData(order)),
      sinpePhone: formatSinpePhone(account.phone),
      sinpeHolder: account.holder,
      verificationHours: VERIFICATION_HOURS,
    });
  } catch (error) {
    console.error(`⚠ No se pudo enviar el correo de instrucciones del pedido SINPE ${orderId}:`, error.message);
  }
};

/**
 * El cliente avisa que ya transfirió: se le avisa a la empresa para que
 * revise el banco. Además evita que la cancelación automática le cancele
 * un pedido pagado.
 *
 * El correo sale solo la primera vez (UPDATE condicional): tocar el botón
 * de nuevo no lo repite.
 */
export const reportSinpePayment = async (orderId, userId) => {
  const [result] = await pool.query(
    `UPDATE orders SET customer_reported_at = NOW()
     WHERE id = ? AND user_id = ? AND payment_method = ?
       AND status = 'pending' AND customer_reported_at IS NULL`,
    [orderId, userId, SINPE_METHOD],
  );
  if (result.affectedRows === 0) return false;

  // Sin await: el cliente no espera a que salga el correo.
  notifySinpePaymentReported(orderId);
  return true;
};

const notifySinpePaymentReported = async (orderId) => {
  try {
    const order = await loadSinpeOrder(orderId);
    await sendSinpeReportedEmail(await buildEmailData(order));
  } catch (error) {
    console.error(`⚠ No se pudo avisar a la empresa del SINPE ${orderId}:`, error.message);
  }
};

/**
 * Un admin vio el SINPE en el banco y confirma el pago. Hace lo mismo que
 * la confirmación de Tilopay: marcar pagado, descontar stock y enviar los
 * correos de confirmación.
 *
 * El UPDATE condicional (status = 'pending') hace la operación idempotente:
 * dos toques seguidos no descuentan stock ni envían correos dos veces.
 *
 * @returns {Promise<boolean>} false si el pedido no existe o ya no está pendiente
 */
export const confirmSinpeOrder = async (orderId) => {
  const [result] = await pool.query(
    `UPDATE orders SET status = 'paid', confirmed_at = NOW()
     WHERE id = ? AND payment_method = ? AND status = 'pending'`,
    [orderId, SINPE_METHOD],
  );
  if (result.affectedRows === 0) return false;

  const sobreventa = await decrementStockForOrder(pool, orderId);
  if (sobreventa.length > 0) {
    console.error(`⚠ SOBREVENTA en la orden SINPE ${orderId}:`, JSON.stringify(sobreventa));
  }

  try {
    const order = await loadSinpeOrder(orderId);
    await sendOrderEmails(await buildEmailData(order));
  } catch (error) {
    console.error(`⚠ Pedido SINPE ${orderId} confirmado, pero falló el envío de correos:`, error.message);
  }

  return true;
};

/**
 * Cancela un pedido SINPE pendiente y le avisa al cliente. El stock no se
 * toca: solo se descuenta al confirmar.
 *
 * @returns {Promise<boolean>} false si el pedido no existe o ya no está pendiente
 */
export const cancelSinpeOrder = async (orderId) => {
  const [result] = await pool.query(
    `UPDATE orders SET status = 'cancelled'
     WHERE id = ? AND payment_method = ? AND status = 'pending'`,
    [orderId, SINPE_METHOD],
  );
  if (result.affectedRows === 0) return false;

  const order = await loadSinpeOrder(orderId);
  await sendSinpeCancelledEmail({
    orderId: order.tilopay_reference,
    clientName: order.user_name,
    clientEmail: order.user_email,
  });

  return true;
};

/**
 * Cancela los pedidos SINPE que pasaron el plazo sin que el cliente avisara
 * que pagó. Los que sí avisaron quedan para revisión manual: cancelarlos
 * podría dejar sin pedido a alguien que ya transfirió.
 */
export const expireStaleSinpeOrders = async () => {
  try {
    const [rows] = await pool.query(
      `SELECT id FROM orders
       WHERE payment_method = ? AND status = 'pending'
         AND customer_reported_at IS NULL
         AND created_at < NOW() - INTERVAL ? HOUR`,
      [SINPE_METHOD, SINPE_EXPIRATION_HOURS],
    );

    for (const { id } of rows) {
      if (await cancelSinpeOrder(id)) {
        console.log(`✓ Pedido SINPE ${id} cancelado por falta de pago`);
      }
    }
  } catch (error) {
    console.error('⚠ Error cancelando pedidos SINPE vencidos:', error.message);
  }
};
