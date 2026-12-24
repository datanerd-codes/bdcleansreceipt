import { amountToWords, formatCurrency } from '../../utils/currency'
import { formatDate, formatDateTime } from '../../utils/date'

export default function ReceiptDocument({ receipt, company = {} }) {
  if (!receipt) return null

  const logoSrc = company.logo_url || '/brand/brilla-logo.jpg'
  const currency = company.currency || 'GHS'
  const brandColor = company.brand_color || '#0A2E57'
  const accentColor = company.accent_color || '#AF6F1F'
  const watermarkOpacity = Math.min(0.25, Math.max(0.03, Number(company.watermark_opacity ?? 0.08)))

  return (
    <div className="receipt-print-sheet relative mx-auto w-full max-w-[794px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Subtle Logo Watermark (automatically uses any uploaded company logo) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <img
          src={logoSrc}
          alt=""
          style={{ opacity: watermarkOpacity }}
          className="h-72 w-72 select-none object-contain mix-blend-multiply"
        />
      </div>

      {/* Top Brand Bar */}
      <div className="h-2 w-full" style={{ backgroundColor: brandColor }} />
      <div className="h-1 w-full" style={{ backgroundColor: accentColor }} />

      <div className="relative z-10 p-6 sm:p-10">
        {/* Header */}
        <div className="flex flex-col justify-between gap-6 border-b border-slate-200 pb-6 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-1">
              <img
                src={logoSrc}
                alt={company.company_name || 'BrillaAgency'}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <h1
                className="text-xl font-bold uppercase tracking-tight"
                style={{ color: brandColor }}
              >
                {company.company_name || 'BRILLAAGENCY'}
              </h1>
              <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                {company.address && <p>{company.address}</p>}
                <p>{[company.phone, company.email].filter(Boolean).join(' • ')}</p>
                {(company.website || company.registration_number) && (
                  <p>
                    {[
                      company.website,
                      company.registration_number ? `Reg: ${company.registration_number}` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="sm:text-right">
            <p
              className="text-[11px] font-bold uppercase tracking-widest"
              style={{ color: accentColor }}
            >
              Official Payment Receipt
            </p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900">
              {receipt.receipt_number}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Issued: {formatDateTime(receipt.issued_at)}
            </p>
            {receipt.receipt_status === 'voided' && (
              <span className="mt-2 inline-block rounded border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-rose-700">
                Voided
              </span>
            )}
          </div>
        </div>

        {/* Client & Property Info */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-md border border-slate-200 bg-slate-50/80 p-4">
            <p
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: accentColor }}
            >
              Received From (Client)
            </p>
            <p className="mt-1.5 text-sm font-semibold text-slate-900">{receipt.client_name}</p>
            <div className="mt-1 space-y-0.5 text-xs text-slate-600">
              {receipt.client_phone && <p>Phone: {receipt.client_phone}</p>}
              {receipt.client_email && <p>Email: {receipt.client_email}</p>}
              {receipt.client_address && <p>Address: {receipt.client_address}</p>}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/80 p-4">
            <p
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: accentColor }}
            >
              Property & Transaction
            </p>
            <p className="mt-1.5 text-sm font-semibold text-slate-900">
              {receipt.property_title || receipt.transaction_type}
            </p>
            <div className="mt-1 space-y-0.5 text-xs text-slate-600">
              <p>
                Transaction Ref:{' '}
                <span className="font-mono font-medium text-slate-800">
                  {receipt.transaction_reference}
                </span>{' '}
                ({receipt.transaction_type})
              </p>
              {receipt.property_reference && (
                <p>
                  Property Ref:{' '}
                  <span className="font-mono font-medium text-slate-800">
                    {receipt.property_reference}
                  </span>
                </p>
              )}
              {receipt.property_location && <p>Location: {receipt.property_location}</p>}
            </div>
          </div>
        </div>

        {/* Financial Breakdown Table */}
        <div className="mt-6 overflow-hidden rounded-md border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead style={{ backgroundColor: brandColor }} className="text-xs uppercase text-white">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Payment Description</th>
                <th className="px-4 py-2.5 font-semibold">Method</th>
                <th className="px-4 py-2.5 text-right font-semibold">Amount Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white/80">
              <tr>
                <td className="px-4 py-3.5 text-slate-800">
                  <p className="font-medium">{receipt.payment_description}</p>
                  {receipt.payment_reference && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      Payment Ref: {receipt.payment_reference} • Date:{' '}
                      {formatDate(receipt.payment_date || receipt.issued_at)}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                  {receipt.payment_method}
                </td>
                <td className="px-4 py-3.5 text-right font-mono text-base font-bold tabular-nums text-slate-900">
                  {formatCurrency(receipt.amount, currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Amount in Words + Balance Summary */}
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <p
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: accentColor }}
            >
              Amount Paid in Words
            </p>
            <p className="mt-1 rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-900">
              {amountToWords(receipt.amount, currency)}
            </p>
            <p className="mt-2.5 text-xs text-slate-600">
              Received By:{' '}
              <span className="font-semibold text-slate-900">{receipt.issued_by_name}</span>
            </p>
            {receipt.void_reason && (
              <p className="mt-1 text-xs font-medium text-rose-700">
                Void Reason: {receipt.void_reason}
              </p>
            )}
          </div>

          <div className="sm:col-span-5">
            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/90 p-4 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Total Agreed Amount</span>
                <span className="font-mono font-medium tabular-nums text-slate-900">
                  {formatCurrency(receipt.total_amount ?? receipt.amount, currency)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-slate-900">
                <span>This Payment</span>
                <span className="font-mono tabular-nums text-emerald-700">
                  {formatCurrency(receipt.amount, currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Total Paid to Date</span>
                <span className="font-mono font-medium tabular-nums text-slate-900">
                  {formatCurrency(receipt.total_paid_on_txn ?? receipt.amount, currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Outstanding Balance</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(receipt.outstanding_balance_after ?? 0, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Authorised Signature Area */}
        <div className="mt-10 grid grid-cols-2 gap-8 pt-4">
          <div>
            <div className="h-12 border-b border-slate-300" />
            <p className="mt-1.5 text-xs font-semibold text-slate-900">{receipt.issued_by_name}</p>
            <p className="text-[11px] text-slate-500">Received By (BrillaAgency)</p>
          </div>
          <div>
            <div className="flex h-12 items-end border-b border-slate-300 pb-1">
              {company.signature_url && (
                <img
                  src={company.signature_url}
                  alt="Authorised signature"
                  className="max-h-11 object-contain"
                />
              )}
            </div>
            <p className="mt-1.5 text-xs font-semibold text-slate-900">
              {company.signatory_name || 'Authorised Signatory'}
            </p>
            <p className="text-[11px] text-slate-500">
              {company.signatory_title || 'Managing Director'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 border-t border-slate-200 pt-4 text-center text-[11px] text-slate-500">
          {company.receipt_footer || 'Thank you for choosing BrillaAgency.'}
        </div>
      </div>
    </div>
  )
}
