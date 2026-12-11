import { useState } from 'react'
import { API_CONFIG, buildFullUrl } from '../../config/api'

/**
 * Pago por SINPE Móvil directo: crear el pedido, leer su estado y avisar
 * que el cliente ya transfirió. La confirmación la hace un admin.
 */
export const useSinpePayment = () => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const request = async (endpoint, params, options = {}) => {
    const token = localStorage.getItem('token')

    const response = await fetch(buildFullUrl(endpoint, params), {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` })
      }
    })

    const data = await response.json()
    if (!response.ok) {
      throw new Error(data.message || 'Error en el pedido')
    }
    return data
  }

  // Envuelve una llamada con el estado de carga y error del hook.
  const withStatus = async (fn) => {
    try {
      setLoading(true)
      setError(null)
      return await fn()
    } catch (err) {
      setError(err.message)
      throw err
    } finally {
      setLoading(false)
    }
  }

  const createSinpeOrder = (shippingData) =>
    withStatus(() => request(API_CONFIG.ENDPOINTS.SINPE_CREATE_ORDER, null, {
      method: 'POST',
      body: JSON.stringify(shippingData)
    }))

  const getSinpeOrder = (id) =>
    withStatus(() => request(API_CONFIG.ENDPOINTS.SINPE_ORDER, { id }))

  const reportSinpePayment = (id) =>
    withStatus(() => request(API_CONFIG.ENDPOINTS.SINPE_REPORT_PAYMENT, { id }, { method: 'POST' }))

  return { createSinpeOrder, getSinpeOrder, reportSinpePayment, loading, error }
}
