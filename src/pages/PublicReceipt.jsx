import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Download, Printer, ShieldCheck } from 'lucide-react'
import LoadingState from '../components/common/LoadingState'
import ReceiptDocument from '../components/receipts/ReceiptDocument'
import { getPublicReceiptBundle } from '../services/receiptService'
import { downloadReceiptPdf } from '../utils/receiptPdf'

export default function PublicReceipt() {
  const { token } = useParams()
  const [bundle, setBundle] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getPublicReceiptBundle(token)
      .then((res) => {
        if (!active) return
        if (!res || !res.receipt) {
          setError('This receipt link is invalid or sharing has been disabled.')
        } else {
          setBundle(res)
        }
      })
      .catch(() => {
        if (active) setError('Could not verify this receipt.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingState label="Verifying official BrillaAgency receipt..." />
      </div>
    )
  }

  if (error || !bundle) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Receipt Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
        </div>
      </div>
    )
  }

  const { receipt, company } = bundle

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="no-print mx-auto mb-5 flex max-w-[794px] flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="h-4 w-4" />
          Verified Official Receipt • {company?.company_name || 'BrillaAgency'}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadReceiptPdf(receipt, company)}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      <ReceiptDocument receipt={receipt} company={company} />
    </div>
  )
}
