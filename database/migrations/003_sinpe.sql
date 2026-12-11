-- ============================================================
-- SINPE Móvil directo (sin Tilopay), con confirmación manual
-- Fecha: 2026-12
-- ============================================================
-- Correr UNA vez sobre la BD EXISTENTE (local y Hostinger).
--
-- El cliente transfiere al número del negocio y un admin confirma
-- el pago desde /admin/sinpe al verlo en el banco.
-- ============================================================


-- 1. Nuevo método de pago.
ALTER TABLE orders
  MODIFY payment_method ENUM('tilopay','paypal','sinpe') DEFAULT 'tilopay';


-- 2. Seguimiento del pago SINPE.
--    customer_reported_at: el cliente tocó "Ya hice el SINPE". Si está
--      vacío después de 24 h, el pedido se cancela solo.
--    confirmed_at: cuándo un admin confirmó el pago.
ALTER TABLE orders
  ADD COLUMN customer_reported_at DATETIME DEFAULT NULL,
  ADD COLUMN confirmed_at DATETIME DEFAULT NULL;


-- 3. Cuenta destino que se le muestra al cliente.
--    Se edita con un UPDATE, sin redeploy.
INSERT INTO settings (setting_key, setting_value, description) VALUES
('sinpe_phone', '88613532', 'Número de SINPE Móvil que recibe los pagos'),
('sinpe_holder', 'Marcos Oviedo Rojas', 'Titular del número de SINPE Móvil')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);
