import { useState } from 'react'
import { API_CONFIG, buildFullUrl } from '../../config/api'

/**
 * Hook para manejar todas las operaciones del panel de administración.
 * Centraliza las llamadas a la API de admin con autenticación JWT.
 * 
 * El token JWT se obtiene de localStorage y se envía en el header Authorization.
 */
export const useAdmin = () => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  /**
   * Función genérica para realizar peticiones al API de admin
   */
  const request = async (endpoint, method = 'GET', body = null) => {
    setLoading(true)
    setError(null)
    try {
      const token = localStorage.getItem('token')
      
      const options = { 
        method, 
        headers: {
          'Content-Type': 'application/json'
        }
      }
      
      if (token) {
        options.headers['Authorization'] = `Bearer ${token}`
      }
      
      if (body) options.body = JSON.stringify(body)

      const response = await fetch(`${API_CONFIG.BASE_URL}/api/admin${endpoint}`, options)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Error en la petición')
      }

      return data
    } catch (err) {
      setError(err.message)
      throw err
    } finally {
      setLoading(false)
    }
  }

  // ---- Estadísticas ----
  const getStats = () => request('/stats')

  // ---- Productos ----
  const getProducts = () => request('/products')
  const getProduct = (id) => request(`/products/${id}`)
  const createProduct = (product) => request('/products', 'POST', product)
  const updateProduct = (id, product) => request(`/products/${id}`, 'PUT', product)
  const deleteProduct = (id) => request(`/products/${id}`, 'DELETE')
  const archiveProduct = (id, active) => request(`/products/${id}/archive`, 'PATCH', { active })

  // ---- Cafés (el producto que ve el cliente; products son sus presentaciones) ----
  const getCoffees = () => request('/coffees')
  const getCoffee = (id) => request(`/coffees/${id}`)
  const createCoffee = (coffee) => request('/coffees', 'POST', coffee)
  const updateCoffee = (id, coffee) => request(`/coffees/${id}`, 'PUT', coffee)
  const deleteCoffee = (id) => request(`/coffees/${id}`, 'DELETE')

  // ---- Órdenes ----
  const getOrders = () => request('/orders')
  const updateOrderStatus = (id, status) => request(`/orders/${id}/status`, 'PATCH', { status })

  // ---- SINPE Móvil ----
  const getSinpeOrders = () => request('/sinpe')
  const confirmSinpeOrder = (id) => request(`/sinpe/${id}/confirm`, 'POST')
  const cancelSinpeOrder = (id) => request(`/sinpe/${id}/cancel`, 'POST')

  // ---- Usuarios ----
  const getUsers = () => request('/users')
  const updateUserRole = (id, role) => request(`/users/${id}/role`, 'PATCH', { role })
  const deleteUser = (id) => request(`/users/${id}`, 'DELETE')

  // ---- Contactos ----
  const getContacts = () => request('/contacts')
  const deleteContact = (id) => request(`/contacts/${id}`, 'DELETE')

  // ---- Configuración ----
  const updateShippingCost = (shippingCost) => request('/settings/shipping', 'PUT', { shippingCost })

  return {
    loading,
    error,
    getStats,
    getProducts,
    getProduct,
    createProduct,
    updateProduct,
    deleteProduct,
    archiveProduct,
    getCoffees,
    getCoffee,
    createCoffee,
    updateCoffee,
    deleteCoffee,
    getOrders,
    updateOrderStatus,
    getSinpeOrders,
    confirmSinpeOrder,
    cancelSinpeOrder,
    getUsers,
    updateUserRole,
    deleteUser,
    getContacts,
    deleteContact,
    updateShippingCost
  }
}
