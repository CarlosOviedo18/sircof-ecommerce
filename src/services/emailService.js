import nodemailer from 'nodemailer';
import {
  clientEmailTemplate,
  companyEmailTemplate,
  sinpePendingClientTemplate,
  sinpeCancelledClientTemplate,
} from '../templates/emailTemplates.js';

// Configurar transporte de email
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

// Verificar conexión
transporter.verify((error, success) => {
  if (error) {
    console.error('Error en configuración de email:', error);
  } else {
    console.log('✓ Servidor de email listo');
  }
});

// Enviar email al cliente
export const sendClientEmail = async (email, orderData) => {
  try {
    await transporter.sendMail({
      from: `"${process.env.COMPANY_NAME}" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: `Confirmación de Pedido #${orderData.orderId}`,
      html: clientEmailTemplate(orderData),
    });
    console.log(`✓ Email enviado a cliente: ${email}`);
    return true;
  } catch (error) {
    console.error('✗ Error al enviar email al cliente:', error.message);
    return false;
  }
};

// Enviar email a la empresa
export const sendCompanyEmail = async (orderData) => {
  try {
    await transporter.sendMail({
      from: `"${process.env.COMPANY_NAME}" <${process.env.EMAIL_USER}>`,
      to: process.env.COMPANY_EMAIL,
      subject: `Nuevo Pedido #${orderData.orderId} - ${orderData.clientName}`,
      html: companyEmailTemplate(orderData),
    });
    console.log(`✓ Email enviado a empresa`);
    return true;
  } catch (error) {
    console.error('✗ Error al enviar email a empresa:', error.message);
    return false;
  }
};

// Función unificada para enviar ambos emails
export const sendOrderEmails = async (orderData) => {
  try {
    const clientResult = await sendClientEmail(orderData.clientEmail, orderData);
    const companyResult = await sendCompanyEmail(orderData);
    
    return {
      success: clientResult && companyResult,
      clientEmailSent: clientResult,
      companyEmailSent: companyResult,
    };
  } catch (error) {
    console.error('✗ Error al enviar emails:', error.message);
    return {
      success: false,
      clientEmailSent: false,
      companyEmailSent: false,
      error: error.message,
    };
  }
};

// ============================================================
// SINPE Móvil
// ============================================================

const sendMail = async ({ to, subject, html }) => {
  try {
    await transporter.sendMail({
      from: `"${process.env.COMPANY_NAME}" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
    });
    return true;
  } catch (error) {
    console.error(`✗ Error al enviar email "${subject}":`, error.message);
    return false;
  }
};

// Pedido SINPE creado: instrucciones de pago al cliente.
export const sendSinpeInstructionsEmail = (orderData) =>
  sendMail({
    to: orderData.clientEmail,
    subject: `Pedido #${orderData.orderId} recibido - completa tu SINPE Móvil`,
    html: sinpePendingClientTemplate(orderData),
  });

// El cliente tocó "Ya hice el SINPE": recién ahí se avisa a la empresa,
// para que solo revise el banco cuando hay una transferencia que buscar.
export const sendSinpeReportedEmail = (orderData) =>
  sendMail({
    to: process.env.COMPANY_EMAIL,
    subject: `SINPE por verificar #${orderData.orderId} - ₡${Number(orderData.total).toLocaleString('es-CR')} - ${orderData.clientName}`,
    html: companyEmailTemplate({
      ...orderData,
      notice: `<strong>El cliente dice que ya hizo el SINPE Móvil.</strong> Buscá en el banco una transferencia con la descripción <strong>${orderData.orderId}</strong> y confirmala en el panel (sección SINPE Móvil).`,
    }),
  });

export const sendSinpeCancelledEmail = (orderData) =>
  sendMail({
    to: orderData.clientEmail,
    subject: `Pedido #${orderData.orderId} cancelado`,
    html: sinpeCancelledClientTemplate(orderData),
  });
