import { jsPDF } from 'jspdf'
import { amountToWords, formatCurrency } from './currency'
import { formatDate, formatDateTime } from './date'

function hexToRgb(hex, fallback = [15, 23, 42]) {
  const clean = String(hex || '').replace('#', '').trim()
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

/**
 * Loads any image URL (PNG, JPG, WebP, or SVG) into a crisp PNG data URL + dimensions
 * so jsPDF can embed both the header logo and centered watermark reliably.
 */
export async function loadImageAsPngDataUrl(src, maxDim = 420, removeWhiteBg = false) {
  if (!src) return null
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const w = img.naturalWidth || 240
        const h = img.naturalHeight || 240
        const scale = Math.min(1, maxDim / Math.max(w, h))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(w * scale))
        canvas.height = Math.max(1, Math.round(h * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        if (removeWhiteBg) {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const d = imgData.data
          for (let i = 0; i < d.length; i += 4) {
            if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) {
              d[i + 3] = 0
            }
          }
          ctx.putImageData(imgData, 0, 0)
        }
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        })
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/**
 * Builds a print-ready A4 PDF receipt for BrillaAgency.
 * Automatically places the active company logo in the header AND as a centered translucent watermark.
 */
export async function createReceiptPdf(receipt, company = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const pageW = 210
  const pageH = 297
  const margin = 16
  const contentW = pageW - margin * 2

  const primaryRgb = hexToRgb(company.brand_color, [10, 46, 87])
  const accentRgb = hexToRgb(company.accent_color, [175, 111, 31])
  const currency = company.currency || 'GHS'
  const logoSrc = company.logo_url || '/brand/brilla-logo.jpg'
  const logoAsset = await loadImageAsPngDataUrl(logoSrc, 500, false)
  const watermarkAsset = await loadImageAsPngDataUrl(logoSrc, 500, true)
  const signatureAsset = company.signature_url
    ? await loadImageAsPngDataUrl(company.signature_url, 400, true)
    : null

  // 1. Subtle centered watermark from the company logo
  if (watermarkAsset) {
    try {
      const wmOpacity = Math.min(0.25, Math.max(0.04, Number(company.watermark_opacity ?? 0.08)))
      const maxWm = 92
      const ratio = watermarkAsset.width / watermarkAsset.height
      const wmW = ratio >= 1 ? maxWm : maxWm * ratio
      const wmH = ratio >= 1 ? maxWm / ratio : maxWm
      const wmX = (pageW - wmW) / 2
      const wmY = (pageH - wmH) / 2 - 4

      if (typeof doc.GState === 'function') {
        doc.saveGraphicsState()
        doc.setGState(new doc.GState({ opacity: wmOpacity }))
        doc.addImage(watermarkAsset.dataUrl, 'PNG', wmX, wmY, wmW, wmH)
        doc.restoreGraphicsState()
      }
    } catch {
      // Fallback safely if GState is unavailable
    }
  }

  // 2. Top accent border bar
  doc.setFillColor(...primaryRgb)
  doc.rect(0, 0, pageW, 5, 'F')
  doc.setFillColor(...accentRgb)
  doc.rect(0, 5, pageW, 1.5, 'F')

  // 3. Company Header
  let cursorY = 18
  if (logoAsset) {
    const maxLogoH = 18
    const maxLogoW = 36
    const ratio = logoAsset.width / logoAsset.height
    let drawW = maxLogoH * ratio
    let drawH = maxLogoH
    if (drawW > maxLogoW) {
      drawW = maxLogoW
      drawH = maxLogoW / ratio
    }
    doc.addImage(logoAsset.dataUrl, 'PNG', margin, cursorY, drawW, drawH)
  }

  const infoX = logoAsset ? margin + 40 : margin
  doc.setTextColor(...primaryRgb)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.text((company.company_name || 'BRILLAAGENCY').toUpperCase(), infoX, cursorY + 6)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  const contactLines = [
    company.address,
    [company.phone, company.email].filter(Boolean).join('  •  '),
    [company.website, company.registration_number ? `Reg: ${company.registration_number}` : null]
      .filter(Boolean)
      .join('  •  '),
  ].filter(Boolean)
  contactLines.forEach((line, idx) => {
    doc.text(String(line), infoX, cursorY + 11.5 + idx * 4.2)
  })

  // Right-side Receipt Title & Number Badge
  doc.setTextColor(...accentRgb)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.text('OFFICIAL PAYMENT RECEIPT', pageW - margin, cursorY + 4, { align: 'right' })

  doc.setTextColor(...primaryRgb)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(receipt.receipt_number || 'BA-REC', pageW - margin, cursorY + 11, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  doc.text(`Issued: ${formatDateTime(receipt.issued_at)}`, pageW - margin, cursorY + 16.5, { align: 'right' })

  if (receipt.receipt_status === 'voided') {
    doc.setFillColor(254, 226, 226)
    doc.roundedRect(pageW - margin - 26, cursorY + 19, 26, 6, 1.5, 1.5, 'F')
    doc.setTextColor(185, 28, 28)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text('VOIDED', pageW - margin - 13, cursorY + 23.2, { align: 'center' })
  }

  cursorY += 30
  doc.setDrawColor(226, 232, 240)
  doc.setLineWidth(0.4)
  doc.line(margin, cursorY, pageW - margin, cursorY)

  // 4. Client & Transaction/Property Two-Column Summary
  cursorY += 8
  const colW = (contentW - 8) / 2
  const leftX = margin
  const rightX = margin + colW + 8

  doc.setFillColor(248, 250, 252)
  doc.roundedRect(leftX, cursorY, colW, 38, 2, 2, 'F')
  doc.roundedRect(rightX, cursorY, colW, 38, 2, 2, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...accentRgb)
  doc.text('RECEIVED FROM (CLIENT)', leftX + 4, cursorY + 6)
  doc.text('PROPERTY & TRANSACTION', rightX + 4, cursorY + 6)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.setTextColor(...primaryRgb)
  doc.text(receipt.client_name || '—', leftX + 4, cursorY + 13)
  doc.text(receipt.property_title || receipt.transaction_type || 'Real Estate Transaction', rightX + 4, cursorY + 13)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  const clientDetails = [
    receipt.client_phone ? `Tel: ${receipt.client_phone}` : null,
    receipt.client_email ? `Email: ${receipt.client_email}` : null,
    receipt.client_address ? `Addr: ${receipt.client_address}` : null,
  ].filter(Boolean)
  clientDetails.slice(0, 3).forEach((line, idx) => {
    doc.text(doc.splitTextToSize(line, colW - 8)[0], leftX + 4, cursorY + 19 + idx * 5)
  })

  const propDetails = [
    `Txn Ref: ${receipt.transaction_reference || '—'}  (${receipt.transaction_type || '—'})`,
    receipt.property_reference ? `Property Ref: ${receipt.property_reference}` : null,
    receipt.property_location ? `Location: ${receipt.property_location}` : null,
  ].filter(Boolean)
  propDetails.slice(0, 3).forEach((line, idx) => {
    doc.text(doc.splitTextToSize(line, colW - 8)[0], rightX + 4, cursorY + 19 + idx * 5)
  })

  // 5. Financial Breakdown Table
  cursorY += 48
  doc.setFillColor(...primaryRgb)
  doc.rect(margin, cursorY, contentW, 9, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text('PAYMENT DESCRIPTION', margin + 4, cursorY + 6)
  doc.text('METHOD', margin + 105, cursorY + 6)
  doc.text('AMOUNT PAID', pageW - margin - 4, cursorY + 6, { align: 'right' })

  cursorY += 9
  const descLines = doc.splitTextToSize(receipt.payment_description || 'Payment received', 94)
  const rowH = Math.max(16, descLines.length * 5 + 8)

  doc.setDrawColor(226, 232, 240)
  doc.rect(margin, cursorY, contentW, rowH)
  doc.setTextColor(...primaryRgb)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.text(descLines, margin + 4, cursorY + 6.5)
  doc.text(receipt.payment_method || '—', margin + 105, cursorY + 6.5)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10.5)
  doc.text(formatCurrency(receipt.amount, currency), pageW - margin - 4, cursorY + 6.5, { align: 'right' })

  cursorY += rowH + 6

  // 6. Totals Summary Box (Right-aligned)
  const summaryX = pageW - margin - 82
  const summaryW = 82
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(226, 232, 240)
  doc.roundedRect(summaryX, cursorY, summaryW, 34, 2, 2, 'FD')

  const rows = [
    ['Total Agreed Price', formatCurrency(receipt.total_amount || receipt.amount, currency), false],
    ['Amount Paid (This Receipt)', formatCurrency(receipt.amount, currency), true],
    ['Cumulative Paid', formatCurrency(receipt.total_paid_on_txn ?? receipt.amount, currency), false],
    ['Outstanding Balance', formatCurrency(receipt.outstanding_balance_after ?? 0, currency), true],
  ]
  rows.forEach(([label, val, bold], idx) => {
    const y = cursorY + 7 + idx * 7
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(71, 85, 105)
    doc.text(label, summaryX + 4, y)
    doc.setTextColor(...primaryRgb)
    doc.text(val, summaryX + summaryW - 4, y, { align: 'right' })
  })

  // 7. Amount in Words & Payment Metadata (Left side alongside totals)
  const wordsW = contentW - summaryW - 8
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...accentRgb)
  doc.text('AMOUNT IN WORDS', margin, cursorY + 5)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...primaryRgb)
  const wordsLines = doc.splitTextToSize(amountToWords(receipt.amount, currency), wordsW)
  doc.text(wordsLines, margin, cursorY + 11)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(71, 85, 105)
  doc.text(`Payment Date: ${formatDate(receipt.payment_date || receipt.issued_at)}`, margin, cursorY + 23)
  doc.text(`Received By: ${receipt.issued_by_name || 'BrillaAgency Staff'}`, margin, cursorY + 28.5)

  // 8. Authorised Signature Area
  cursorY += 50
  doc.setDrawColor(203, 213, 225)
  doc.line(margin, cursorY + 16, margin + 62, cursorY + 16)
  doc.line(pageW - margin - 62, cursorY + 16, pageW - margin, cursorY + 16)

  if (signatureAsset) {
    const sigMaxW = 46
    const sigMaxH = 14
    const ratio = signatureAsset.width / signatureAsset.height
    let sW = sigMaxH * ratio
    let sH = sigMaxH
    if (sW > sigMaxW) {
      sW = sigMaxW
      sH = sigMaxW / ratio
    }
    doc.addImage(signatureAsset.dataUrl, 'PNG', pageW - margin - 54, cursorY + 1, sW, sH)
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(...primaryRgb)
  doc.text(receipt.issued_by_name || 'Staff Receiver', margin, cursorY + 21)
  doc.text(company.signatory_name || 'Authorised Signatory', pageW - margin - 62, cursorY + 21)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text('Received By (BrillaAgency)', margin, cursorY + 25.5)
  doc.text(company.signatory_title || 'Managing Director', pageW - margin - 62, cursorY + 25.5)

  // 9. Footer
  const footerY = pageH - 22
  doc.setDrawColor(226, 232, 240)
  doc.line(margin, footerY, pageW - margin, footerY)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  const footerMsg = doc.splitTextToSize(
    company.receipt_footer || 'Thank you for choosing BrillaAgency.',
    contentW
  )
  doc.text(footerMsg, pageW / 2, footerY + 6, { align: 'center' })

  return doc
}

export async function downloadReceiptPdf(receipt, company) {
  const doc = await createReceiptPdf(receipt, company)
  doc.save(`${receipt.receipt_number || 'BrillaAgency-Receipt'}.pdf`)
}

export function buildWhatsappShareUrl(receipt, company = {}, publicUrl = '') {
  const lines = [
    `*${company.company_name || 'BrillaAgency'} — Official Receipt*`,
    `Receipt No: *${receipt.receipt_number}*`,
    `Client: ${receipt.client_name}`,
    `Property/Ref: ${receipt.property_title || receipt.transaction_reference}`,
    `Amount Paid: *${formatCurrency(receipt.amount, company.currency || 'GHS')}*`,
    `Payment Method: ${receipt.payment_method}`,
    `Outstanding Balance: ${formatCurrency(receipt.outstanding_balance_after ?? 0, company.currency || 'GHS')}`,
    `Date: ${formatDate(receipt.issued_at)}`,
    publicUrl ? `Verify Receipt: ${publicUrl}` : null,
  ].filter(Boolean)
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`
}

export function buildEmailShareUrl(receipt, company = {}, publicUrl = '') {
  const subject = `${company.company_name || 'BrillaAgency'} Official Receipt - ${receipt.receipt_number}`
  const body = [
    `Dear ${receipt.client_name || 'Client'},`,
    '',
    `Please find the details of your official payment receipt from ${company.company_name || 'BrillaAgency'}:`,
    '',
    `Receipt Number: ${receipt.receipt_number}`,
    `Transaction Reference: ${receipt.transaction_reference}`,
    receipt.property_title ? `Property: ${receipt.property_title}` : null,
    `Payment Description: ${receipt.payment_description}`,
    `Amount Paid: ${formatCurrency(receipt.amount, company.currency || 'GHS')}`,
    `Payment Method: ${receipt.payment_method}`,
    `Outstanding Balance: ${formatCurrency(receipt.outstanding_balance_after ?? 0, company.currency || 'GHS')}`,
    `Date Issued: ${formatDate(receipt.issued_at)}`,
    publicUrl ? `\nView & Verify Receipt: ${publicUrl}` : null,
    '',
    `Thank you for your business.`,
    company.company_name || 'BrillaAgency',
  ]
    .filter((v) => v !== null)
    .join('\n')

  const recipient = receipt.client_email ? encodeURIComponent(receipt.client_email) : ''
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
