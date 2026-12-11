import { Router } from "express";
import pool from "../../database.js";
import { protectRoute } from "../../middleware/auth.js";
import { getCartTotals } from "../../services/orderTotals.js";
import { insertOrderItems } from "../../services/orderItems.js";
import { rejectPackOnTilopay, checkCoffeeShipping } from "../../services/packGuards.js";
import { getSinpeAccount } from "../../services/settingsService.js";
import { notifySinpeOrderCreated, reportSinpePayment } from "../../services/sinpeService.js";
import { SINPE_METHOD, sinpeReference } from "../../shared/sinpe.js";

const router = Router();

const parseOrderId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// POST /api/sinpe/orders - Crea el pedido pendiente a partir del carrito.
// Mismas reglas que Tilopay: monto calculado en el servidor, sin pack y
// solo envíos dentro de Costa Rica.
router.post("/orders", protectRoute, async (req, res) => {
  try {
    const userId = req.user.id;
    const { phone, address, city, postal_code, country, country_code } = req.body;

    const account = await getSinpeAccount();
    if (!account) {
      console.error("⚠ Falta sinpe_phone/sinpe_holder en settings (migración 003_sinpe.sql)");
      return res.status(503).json({ success: false, message: "SINPE Móvil no está disponible en este momento" });
    }

    const totals = await getCartTotals(userId);
    if (totals.items.length === 0) {
      return res.status(400).json({ success: false, message: "Carrito vacío o datos incompletos" });
    }

    // El pack se cobra en dólares por PayPal: misma regla que en Tilopay.
    const packRechazo = rejectPackOnTilopay(totals.hasPack);
    if (packRechazo) {
      return res.status(packRechazo.status).json({ success: false, code: packRechazo.code, message: packRechazo.message });
    }

    const envioRechazo = await checkCoffeeShipping({ country, countryCode: country_code });
    if (!envioRechazo.ok) {
      return res.status(envioRechazo.status).json({ success: false, code: envioRechazo.code, message: envioRechazo.message });
    }

    // Transacción: pedido + items + vaciar carrito, todo o nada.
    // El carrito se vacía acá (y no en la página de éxito, como en Tilopay)
    // porque el pedido ya quedó creado aunque el pago llegue después.
    const conn = await pool.getConnection();
    let orderId;
    let reference;

    try {
      await conn.beginTransaction();

      const [orderResult] = await conn.query(
        `INSERT INTO orders (user_id, total, subtotal, shipping_cost, status, payment_method, phone, address, city, postal_code, country)
         VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          totals.total,
          totals.subtotal,
          totals.shippingCost,
          SINPE_METHOD,
          phone || null,
          address || null,
          city || null,
          postal_code || null,
          country || null,
        ],
      );

      orderId = orderResult.insertId;
      reference = sinpeReference(orderId);

      // tilopay_reference es la referencia general del pedido (PayPal también
      // la usa): es lo que sale como número de pedido en los correos.
      await conn.query("UPDATE orders SET tilopay_reference = ? WHERE id = ?", [reference, orderId]);

      await insertOrderItems(conn, orderId, totals.items);

      await conn.query(
        `DELETE ci FROM cart_items ci
         JOIN carts c ON ci.cart_id = c.id
         WHERE c.user_id = ?`,
        [userId],
      );

      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }

    // Sin await: el cliente no espera a que salgan los correos.
    notifySinpeOrderCreated(orderId);

    res.json({ success: true, orderId, reference });
  } catch (error) {
    if (error.code === "SIN_STOCK") {
      return res.status(400).json({ success: false, code: "SIN_STOCK", message: "Uno o más productos no tienen stock suficiente", items: error.items });
    }
    console.error("Error creando pedido SINPE:", error.message);
    res.status(500).json({ success: false, message: "Error creando el pedido" });
  }
});

// GET /api/sinpe/orders/:id - Datos para la página de instrucciones.
// Solo el dueño del pedido puede verlo.
router.get("/orders/:id", protectRoute, async (req, res) => {
  try {
    const orderId = parseOrderId(req.params.id);
    if (!orderId) {
      return res.status(400).json({ success: false, message: "Pedido inválido" });
    }

    const [rows] = await pool.query(
      `SELECT id, tilopay_reference AS reference, total, status, customer_reported_at
       FROM orders
       WHERE id = ? AND user_id = ? AND payment_method = ?`,
      [orderId, req.user.id, SINPE_METHOD],
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Pedido no encontrado" });
    }

    const order = rows[0];
    const account = await getSinpeAccount();

    res.json({
      success: true,
      order: {
        id: order.id,
        reference: order.reference,
        total: Number(order.total),
        status: order.status,
        reported: order.customer_reported_at !== null,
      },
      account,
    });
  } catch (error) {
    console.error("Error obteniendo pedido SINPE:", error.message);
    res.status(500).json({ success: false, message: "Error obteniendo el pedido" });
  }
});

// POST /api/sinpe/orders/:id/reported - El cliente avisa "Ya hice el SINPE".
router.post("/orders/:id/reported", protectRoute, async (req, res) => {
  try {
    const orderId = parseOrderId(req.params.id);
    if (!orderId) {
      return res.status(400).json({ success: false, message: "Pedido inválido" });
    }

    // Si ya había avisado, no es un error: el resultado para el cliente es el mismo.
    await reportSinpePayment(orderId, req.user.id);
    res.json({ success: true });
  } catch (error) {
    console.error("Error registrando aviso de SINPE:", error.message);
    res.status(500).json({ success: false, message: "Error registrando el aviso" });
  }
});

export default router;
