import { useState } from 'react'
import { Check, Copy, Download, Globe, LoaderCircle, Mail, MessageCircle, Printer } from 'lucide-react'
import Modal from '../common/Modal'
import ReceiptDocument from './ReceiptDocument'
import { useCompany } from '../../contexts/CompanyContext'
import { useToast } from '../../contexts/ToastContext'
import {
  buildEmailShareUrl,
  buildWhatsappShareUrl,
  downloadReceiptPdf,
} from '../../utils/receiptPdf'
import { logReceiptEvent, setReceiptPublicShare } from '../../services/receiptService'

export default function ReceiptPreviewModal({ receipt, open, onClose, onUpdated }) {
  const { company } = useCompany()
  const toast = useToast()
  const [downloading, setDownloading] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [copied, setCopied] = useState(false)

  if (!receipt) return null

  const appOrigin = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, '')
  const publicUrl = receipt.is_public ? `${appOrigin}/r/${receipt.public_token}` : ''

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await downloadReceiptPdf(receipt, company)
      await logReceiptEvent(
        'receipt_pdf_downloaded',
        receipt.id,
        `Downloaded PDF for receipt ${receipt.receipt_number}`
      )
      toast.success(`Downloaded ${receipt.receipt_number}.pdf`)
    } catch (err) {
      toast.error(err.message || 'Could not generate PDF.')
    } finally {
      setDownloading(false)
    }
  }

  const handlePrint = async () => {
    window.print()
    try {
      await logReceiptEvent(
        'receipt_printed',
        receipt.id,
        `Printed receipt ${receipt.receipt_number}`
      )
    } catch {
      // Non-blocking audit log
    }
  }

  const ensurePublicUrlAndOpen = async (buildUrl) => {
    let url = publicUrl
    if (!url) {
      setSharing(true)
      try {
        const updated = await setReceiptPublicShare(receipt.id, true)
        url = `${appOrigin}/r/${updated.public_token}`
        onUpdated?.({ ...receipt, is_public: true, public_token: updated.public_token })
      } catch (err) {
        toast.error(err.message || 'Could not enable verification link.')
        setSharing(false)
        return
      }
      setSharing(false)
    }
    window.open(buildUrl(url), '_blank', 'noopener,noreferrer')
  }

  const handleToggleShare = async () => {
    setSharing(true)
    try {
      const next = !receipt.is_public
      const updated = await setReceiptPublicShare(receipt.id, next)
      onUpdated?.({ ...receipt, is_public: updated.is_public, public_token: updated.public_token })
      toast.success(next ? 'Public verification link enabled.' : 'Public verification link disabled.')
    } catch (err) {
      toast.error(err.message || 'Could not update share status.')
    } finally {
      setSharing(false)
    }
  }

  const handleCopyLink = async () => {
    if (!publicUrl) return
    await navigator.clipboard.writeText(publicUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Receipt ${receipt.receipt_number}`}
      subtitle={`${receipt.client_name} • ${receipt.transaction_reference}`}
      size="xl"
    >
      <div className="space-y-4">
        {/* Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {downloading ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={() => ensurePublicUrlAndOpen((u) => buildWhatsappShareUrl(receipt, company, u))}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={() => ensurePublicUrlAndOpen((u) => buildEmailShareUrl(receipt, company, u))}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Mail className="h-3.5 w-3.5" />
              Email
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={sharing}
              onClick={handleToggleShare}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                receipt.is_public
                  ? 'border-sky-300 bg-sky-50 text-sky-800'
                  : 'border-slate-300 bg-white text-slate-600'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              {receipt.is_public ? 'Public Link Active' : 'Enable Public Link'}
            </button>
            {receipt.is_public && (
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>
            )}
          </div>
        </div>

        {/* Print-Ready Document Preview */}
        <ReceiptDocument receipt={receipt} company={company} />
      </div>
    </Modal>
  )
}
