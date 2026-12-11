import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthContext } from '../../context/AuthContext'
import { useSinpePayment } from '../../hooks/payment/useSinpePayment'
import { formatSinpePhone } from '../../shared/sinpe'

const COPIED_FEEDBACK_MS = 2000

// Fila con un dato del SINPE y botón para copiarlo: el cliente los pega
// en la app del banco en vez de teclearlos.
function CopyRow({ label, value, copyValue = value }) {
  const { t } = useTranslation('checkout')
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(String(copyValue))
      setCopied(true)
      setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS)
    } catch {
      // Sin permiso de portapapeles: el dato igual está a la vista.
    }
  }

  return (
    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
      <div className="min-w-0">
        <p className="text-sm text-gray-600 font-semibold uppercase tracking-wide">{label}</p>
        <p className="text-xl font-bold text-dark-coffee mt-1 break-words">{value}</p>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="ml-4 flex-shrink-0 text-sm font-semibold text-coffee hover:text-dark-coffee border border-coffee/30 rounded-lg px-3 py-1.5 transition-colors"
      >
        {copied ? t('sinpe.copied') : t('sinpe.copy')}
      </button>
    </div>
  )
}

// Clases completas (no armadas por partes) para que Tailwind las detecte.
const TONES = {
  amber: { header: 'from-amber-50 to-orange-50 border-amber-100', text: 'text-amber-700', circle: 'bg-amber-100' },
  blue: { header: 'from-blue-50 to-sky-50 border-blue-100', text: 'text-blue-700', circle: 'bg-blue-100' },
  green: { header: 'from-green-50 to-emerald-50 border-green-100', text: 'text-green-700', circle: 'bg-green-100' },
  red: { header: 'from-red-50 to-rose-50 border-red-100', text: 'text-red-700', circle: 'bg-red-100' }
}

// Encabezado de color según el estado del pedido.
function StatusHeader({ tone, icon, title, subtitle }) {
  const styles = TONES[tone]

  return (
    <div className={`bg-gradient-to-r ${styles.header} p-8 border-b`}>
      <div className="flex justify-center mb-6">
        <div className={`w-20 h-20 ${styles.circle} rounded-full flex items-center justify-center`}>
          <svg className={`w-10 h-10 ${styles.text}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
          </svg>
        </div>
      </div>
      <h1 className={`text-3xl font-bold ${styles.text} text-center mb-2`}>{title}</h1>
      <p className="text-center text-gray-600 text-lg">{subtitle}</p>
    </div>
  )
}

const ICONS = {
  phone: 'M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  check: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  cross: 'M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z'
}

function SinpeInstructions() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation('checkout')
  const { user } = useAuthContext()
  const { getSinpeOrder, reportSinpePayment, loading } = useSinpePayment()

  const [order, setOrder] = useState(null)
  const [account, setAccount] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [reportError, setReportError] = useState('')

  useEffect(() => {
    if (!user) {
      navigate('/login', { state: { returnTo: `/checkout/sinpe/${orderId}` } })
      return
    }

    getSinpeOrder(orderId)
      .then((data) => {
        setOrder(data.order)
        setAccount(data.account)
      })
      .catch((err) => setLoadError(err.message))
  }, [user, orderId])

  const handleReport = async () => {
    try {
      setReportError('')
      await reportSinpePayment(orderId)
      setOrder((prev) => ({ ...prev, reported: true }))
    } catch (err) {
      setReportError(err.message)
    }
  }

  if (!order && !loadError) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white pt-28 pb-20 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-coffee border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  const header = loadError
    ? { tone: 'red', icon: ICONS.cross, title: t('sinpe.notFoundTitle'), subtitle: loadError }
    : order.status === 'paid'
      ? { tone: 'green', icon: ICONS.check, title: t('sinpe.paidTitle'), subtitle: t('sinpe.paidSubtitle') }
      : order.status === 'cancelled'
        ? { tone: 'red', icon: ICONS.cross, title: t('sinpe.cancelledTitle'), subtitle: t('sinpe.cancelledSubtitle') }
        : order.reported
          ? { tone: 'blue', icon: ICONS.clock, title: t('sinpe.verifyingTitle'), subtitle: t('sinpe.verifyingSubtitle') }
          : { tone: 'amber', icon: ICONS.phone, title: t('sinpe.pendingTitle', { reference: order.reference }), subtitle: t('sinpe.pendingSubtitle') }

  const isPending = order?.status === 'pending'

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white pt-28 pb-20 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
          <StatusHeader {...header} />

          <div className="p-8 space-y-6">
            {/* Datos para hacer el SINPE */}
            {isPending && account && (
              <div className="space-y-3">
                <CopyRow label={t('sinpe.phone')} value={formatSinpePhone(account.phone)} copyValue={account.phone} />
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600 font-semibold uppercase tracking-wide">{t('sinpe.holder')}</p>
                  <p className="text-lg font-semibold text-gray-800 mt-1">{account.holder}</p>
                </div>
                <CopyRow label={t('sinpe.amount')} value={`₡${order.total.toLocaleString('es-CR')}`} copyValue={order.total} />
                <CopyRow label={t('sinpe.description')} value={order.reference} />
              </div>
            )}

            {/* Qué sigue */}
            {isPending && (
              <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
                <p className="text-blue-900 font-semibold mb-1">{t('sinpe.whatNext')}</p>
                <p className="text-blue-900 text-sm">
                  {t('sinpe.whatNextDesc', { hours: t('sinpe.verificationHours') })}
                </p>
                <p className="text-blue-900 text-sm mt-2">{t('sinpe.statusInAccount')}</p>
              </div>
            )}

            {reportError && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {reportError}
              </div>
            )}

            {isPending && !order.reported && (
              <>
                <button
                  type="button"
                  onClick={handleReport}
                  disabled={loading}
                  className="w-full bg-coffee hover:bg-dark-coffee disabled:bg-gray-300 text-white font-bold py-4 rounded-xl transition-colors text-lg shadow-lg"
                >
                  {loading ? t('payment.processing') : t('sinpe.reportButton')}
                </button>
                <p className="text-center text-xs text-gray-400">{t('sinpe.expirationNote')}</p>
              </>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/user-settings"
                className="flex-1 text-center border border-gray-300 hover:border-coffee text-gray-700 font-semibold py-3 rounded-lg transition-colors"
              >
                {t('sinpe.goToAccount')}
              </Link>
              <Link
                to="/tienda"
                className="flex-1 text-center bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-3 rounded-lg transition-colors"
              >
                {t('success.continueShopping')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SinpeInstructions
