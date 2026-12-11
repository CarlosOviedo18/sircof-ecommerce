import { Router } from 'express'
import pool from '../../database.js'
import { protectAdmin } from '../../middleware/adminAuth.js'
import { confirmSinpeOrder, cancelSinpeOrder } from '../../services/sinpeService.js'
import { SINPE_METHOD } from '../../shared/sinpe.js'

const router = Router()

const RECENT_LIMIT = 20

const ORDER_COLUMNS = `
  o.id, o.tilopay_reference AS reference, o.total, o.status, o.phone,
  o.customer_reported_at, o.confirmed_at, o.created_at,
  u.name AS user_name, u.email AS user_email`

const parseOrderId = (value) => {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

// GET /api/admin/sinpe - Pendientes (los que avisaron que pagaron primero)
// y los últimos resueltos.
router.get('/', protectAdmin, async (req, res) => {
  try {
    const [pending] = await pool.query(
      `SELECT ${ORDER_COLUMNS}
       FROM orders o JOIN users u ON o.user_id = u.id
       WHERE o.payment_method = ? AND o.status = 'pending'
       ORDER BY (o.customer_reported_at IS NULL), o.created_at ASC`,
      [SINPE_METHOD]
    )

    const [recent] = await pool.query(
      `SELECT ${ORDER_COLUMNS}
       FROM orders o JOIN users u ON o.user_id = u.id
       WHERE o.payment_method = ? AND o.status <> 'pending'
       ORDER BY COALESCE(o.confirmed_at, o.created_at) DESC
       LIMIT ?`,
      [SINPE_METHOD, RECENT_LIMIT]
    )

    res.json({ success: true, pending, recent })
  } catch (error) {
    console.error('Error en GET /admin/sinpe:', error)
    res.status(500).json({ success: false, message: error.message })
  }
})

// POST /api/admin/sinpe/:id/confirm - El pago se vio en el banco.
router.post('/:id/confirm', protectAdmin, async (req, res) => {
  try {
    const orderId = parseOrderId(req.params.id)
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Pedido inválido' })
    }

    const confirmed = await confirmSinpeOrder(orderId)
    if (!confirmed) {
      return res.status(409).json({ success: false, message: 'El pedido no existe o ya no está pendiente' })
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Error en POST /admin/sinpe/:id/confirm:', error)
    res.status(500).json({ success: false, message: error.message })
  }
})

// POST /api/admin/sinpe/:id/cancel - El pago nunca llegó.
router.post('/:id/cancel', protectAdmin, async (req, res) => {
  try {
    const orderId = parseOrderId(req.params.id)
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'Pedido inválido' })
    }

    const cancelled = await cancelSinpeOrder(orderId)
    if (!cancelled) {
      return res.status(409).json({ success: false, message: 'El pedido no existe o ya no está pendiente' })
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Error en POST /admin/sinpe/:id/cancel:', error)
    res.status(500).json({ success: false, message: error.message })
  }
})

export default router
