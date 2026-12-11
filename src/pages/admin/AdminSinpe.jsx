import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAdmin } from '../../hooks/admin/useAdmin'

const formatCRC = (amount) => `₡${Number(amount).toLocaleString('es-CR')}`

// "hace 2 horas", "2 hours ago": la antigüedad importa más que la fecha
// para decidir si un pedido se paga o se cancela.
const timeAgo = (date, locale) => {
  const minutes = Math.round((new Date(date) - Date.now()) / 60000)
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return rtf.format(hours, 'hour')
  return rtf.format(Math.round(hours / 24), 'day')
}

function PendingCard({ order, locale, disabled, onConfirm, onCancel }) {
  const { t } = useTranslation('admin')
  const reported = order.customer_reported_at !== null

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xl font-bold text-gray-900">{order.reference}</p>
          <p className="text-sm text-gray-500 truncate">{order.user_name}</p>
          <p className="text-xs text-gray-400">{timeAgo(order.created_at, locale)}</p>
        </div>
        <p className="text-2xl font-bold text-amber-600 flex-shrink-0">{formatCRC(order.total)}</p>
      </div>

      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
        reported ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'
      }`}>
        <span className={`w-2 h-2 rounded-full ${reported ? 'bg-green-500' : 'bg-gray-400'}`} />
        {reported ? t('sinpe.reported') : t('sinpe.notReported')}
      </span>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onConfirm(order)}
          disabled={disabled}
          className="bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white font-bold py-3 rounded-lg transition-colors"
        >
          {t('sinpe.confirm')}
        </button>
        <button
          type="button"
          onClick={() => onCancel(order)}
          disabled={disabled}
          className="bg-white border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-50 font-bold py-3 rounded-lg transition-colors"
        >
          {t('sinpe.cancel')}
        </button>
      </div>
    </div>
  )
}

function AdminSinpe() {
  const { t, i18n } = useTranslation('admin')
  const { getSinpeOrders, confirmSinpeOrder, cancelSinpeOrder, loading } = useAdmin()
  const [pending, setPending] = useState([])
  const [recent, setRecent] = useState([])
  const [feedback, setFeedback] = useState(null)

  const locale = i18n.language === 'en' ? 'en-US' : 'es-CR'

  const loadOrders = () =>
    getSinpeOrders()
      .then((data) => {
        setPending(data.pending)
        setRecent(data.recent)
      })
      .catch((err) => setFeedback({ type: 'error', message: err.message }))

  useEffect(() => {
    loadOrders()
  }, [])

  useEffect(() => {
    if (feedback) {
      const timer = setTimeout(() => setFeedback(null), 4000)
      return () => clearTimeout(timer)
    }
  }, [feedback])

  // Confirmar y cancelar comparten el flujo: preguntar, ejecutar, recargar.
  const runAction = async (order, { confirmText, action, successText }) => {
    if (!window.confirm(confirmText)) return
    try {
      await action(order.id)
      setFeedback({ type: 'success', message: successText })
      loadOrders()
    } catch (err) {
      setFeedback({ type: 'error', message: err.message })
    }
  }

  const handleConfirm = (order) => runAction(order, {
    confirmText: t('sinpe.confirmPrompt', { reference: order.reference, total: formatCRC(order.total) }),
    action: confirmSinpeOrder,
    successText: t('sinpe.confirmed', { reference: order.reference })
  })

  const handleCancel = (order) => runAction(order, {
    confirmText: t('sinpe.cancelPrompt', { reference: order.reference }),
    action: cancelSinpeOrder,
    successText: t('sinpe.cancelled', { reference: order.reference })
  })

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('sinpe.title')}</h1>
          <p className="text-sm text-gray-500 mt-1">{t('sinpe.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={loadOrders}
          disabled={loading}
          className="flex-shrink-0 text-sm font-medium text-amber-700 border border-amber-300 hover:bg-amber-50 rounded-lg px-3 py-2 transition-colors disabled:opacity-50"
        >
          {t('sinpe.refresh')}
        </button>
      </div>

      {/* Feedback */}
      {feedback && (
        <div className={`px-4 py-3 rounded-lg text-sm font-medium ${
          feedback.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {feedback.message}
        </div>
      )}

      {/* Pendientes */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
          {t('sinpe.pendingCount', { count: pending.length })}
        </h2>
        {pending.length > 0 ? (
          pending.map(order => (
            <PendingCard
              key={order.id}
              order={order}
              locale={locale}
              disabled={loading}
              onConfirm={handleConfirm}
              onCancel={handleCancel}
            />
          ))
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 py-12 text-center">
            <p className="text-gray-400 text-sm">{t('sinpe.noPending')}</p>
          </div>
        )}
      </section>

      {/* Historial reciente */}
      {recent.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">{t('sinpe.recent')}</h2>
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 divide-y divide-gray-100">
            {recent.map(order => (
              <div key={order.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{order.reference} · {formatCRC(order.total)}</p>
                  <p className="text-xs text-gray-400 truncate">{order.user_name}</p>
                </div>
                <span className={`flex-shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
                  order.status === 'paid' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                }`}>
                  {order.status === 'paid' ? t('sinpe.statusPaid') : t('sinpe.statusCancelled')}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export default AdminSinpe
