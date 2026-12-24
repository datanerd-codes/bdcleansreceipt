import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { loadImageAsPngDataUrl } from './receiptPdf'
import { formatDateTime } from './date'

export function exportToExcel(sheets, filename = 'brillaagency-report.xlsx') {
  const wb = XLSX.utils.book_new()
  sheets.forEach(({ name, rows }) => {
    const ws = XLSX.utils.json_to_sheet(rows && rows.length ? rows : [{ Message: 'No records available' }])
    XLSX.utils.book_append_sheet(wb, ws, String(name || 'Report').slice(0, 31))
  })
  XLSX.writeFile(wb, filename)
}

export async function exportReportPdf({
  title,
  subtitle,
  summary = [],
  columns = [],
  rows = [],
  company = {},
  filename = 'brillaagency-report.pdf',
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const pageW = 297
  const pageH = 210
  const margin = 14
  const contentW = pageW - margin * 2

  const logoAsset = await loadImageAsPngDataUrl(company.logo_url || '/brand/brilla-logo.jpg', 300)

  // Header
  doc.setFillColor(10, 46, 87)
  doc.rect(0, 0, pageW, 4, 'F')

  if (logoAsset) {
    const ratio = logoAsset.width / logoAsset.height
    const h = 12
    const w = Math.min(26, h * ratio)
    doc.addImage(logoAsset.dataUrl, 'PNG', margin, 10, w, h)
  }

  const textX = logoAsset ? margin + 30 : margin
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(10, 46, 87)
  doc.text(`${company.company_name || 'BrillaAgency'} — ${title}`, textX, 15)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(100, 116, 139)
  doc.text(`${subtitle || ''}   •   Generated: ${formatDateTime(new Date())}`, textX, 20.5)

  let y = 28
  if (summary.length > 0) {
    const cardW = (contentW - (summary.length - 1) * 4) / summary.length
    summary.forEach((item, idx) => {
      const x = margin + idx * (cardW + 4)
      doc.setFillColor(248, 250, 252)
      doc.setDrawColor(226, 232, 240)
      doc.roundedRect(x, y, cardW, 15, 1.5, 1.5, 'FD')
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(100, 116, 139)
      doc.text(String(item.label), x + 3, y + 5.5)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.setTextColor(10, 46, 87)
      doc.text(String(item.value), x + 3, y + 11.5)
    })
    y += 21
  }

  // Table header
  const colW = contentW / Math.max(1, columns.length)
  const drawTableHeader = (topY) => {
    doc.setFillColor(10, 46, 87)
    doc.rect(margin, topY, contentW, 8, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(255, 255, 255)
    columns.forEach((col, i) => {
      doc.text(String(col.label).slice(0, 26), margin + i * colW + 2.5, topY + 5.3)
    })
    return topY + 8
  }

  y = drawTableHeader(y)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  rows.forEach((row, rIdx) => {
    if (y > pageH - 16) {
      doc.addPage()
      y = drawTableHeader(14)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
    }
    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252)
      doc.rect(margin, y, contentW, 7, 'F')
    }
    doc.setTextColor(30, 41, 59)
    columns.forEach((col, i) => {
      const val = String(row[col.key] ?? '—').slice(0, 32)
      doc.text(val, margin + i * colW + 2.5, y + 4.8)
    })
    y += 7
  })

  doc.save(filename)
}
