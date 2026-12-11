// ============================================================
// Vocabulario de SINPE Móvil, compartido por FRONTEND y BACKEND.
//
// IMPORTANTE: este archivo se empaqueta al navegador.
//   Solo JavaScript puro (ver la nota de shared/pack.js).
// ============================================================

export const SINPE_METHOD = 'sinpe';

// Un pedido SINPE sin aviso del cliente se cancela solo pasado este plazo.
export const SINPE_EXPIRATION_HOURS = 24;

// Código que el cliente escribe en la descripción del SINPE.
// Corto y solo letras y números: algunos bancos rechazan símbolos
// como "-" en la descripción.
export const sinpeReference = (orderId) => `SC${orderId}`;

// "88613532" -> "8861-3532", como se escribe en Costa Rica.
export const formatSinpePhone = (phone) => {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.length === 8 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits;
};
