export type Receipt = {
  id: string
  organisation_id?: string | null
  receipt_number: string
  customer_name: string
  customer_phone: string | null
  customer_email: string | null
  customer_address: string | null
  service_type: string
  service_description: string
  service_location: string | null
  service_date: string | null
  total_amount: number
  amount_paid: number
  outstanding_balance: number
  payment_method: string
  payment_date: string | null
  payment_status: string
  additional_notes: string | null
  public_token: string
  is_public: boolean
  created_at: string
  created_by: string | null
  created_by_name: string | null
}

export type Settings = {
  organisation_id?: string | null
  business_name: string
  organisation_type?: string | null
  logo_url: string | null
  phone: string | null
  email: string | null
  address: string | null
  website: string | null
  footer_message: string
  currency: string
}

export const blankSettings: Settings = {
  business_name: '',
  organisation_type: 'Professional Services',
  logo_url: null,
  phone: null,
  email: null,
  address: null,
  website: null,
  footer_message: 'Thank you for your business.',
  currency: 'GHS',
}

export function isBaidenCleansSettings(s: Partial<Settings>) {
  return (s.business_name || '').trim().toLowerCase() === 'baiden cleans'
}

export function resolveOrgTagline(s: Partial<Settings>) {
  if (s.organisation_type && s.organisation_type.trim()) return s.organisation_type.trim()
  if (isBaidenCleansSettings(s)) return 'Professional Cleaning Services'
  return 'Official Business Receipt'
}

export function resolveOrgMonogramSvg(name: string) {
  const words = (name || 'SR').trim().split(/\s+/).filter(Boolean)
  const initials = words.length >= 2
    ? `${words[0][0]}${words[1][0]}`.toUpperCase()
    : (words[0] || 'SR').slice(0, 2).toUpperCase()
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none"><rect width="120" height="120" rx="24" fill="#0F172A"/><text x="60" y="72" text-anchor="middle" font-family="Arial, sans-serif" font-size="44" font-weight="700" fill="#FFFFFF">${initials}</text></svg>`
}

export function resolveOrgLogoSrc(s: Partial<Settings>) {
  if (s.logo_url && s.logo_url.trim()) return s.logo_url.trim()
  if (isBaidenCleansSettings(s)) return '/brand/baiden-cleans-icon.svg'
  return `data:image/svg+xml;utf8,${encodeURIComponent(resolveOrgMonogramSvg(s.business_name || 'SR'))}`
}

export const formatGhsNumber = (value: number) =>
  new Intl.NumberFormat('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0)

export const money = (value: number) => `GH₵${formatGhsNumber(value)}`
export const statusFor = (total: number, paid: number) => paid === 0 ? 'Unpaid' : paid >= total ? 'Paid' : 'Partially Paid'

const localHosts = new Set(['localhost', '127.0.0.1', '::1'])

export function getReceiptUrl(token: string) {
  const configured = import.meta.env.VITE_APP_URL?.trim()
  const isDev = import.meta.env.DEV
  const base = configured || (isDev ? window.location.origin : window.location.origin)
  if (!base) return { url: null, publicReady: false, reason: 'Set VITE_APP_URL to the deployed HTTPS app address to create customer links.' }

  try {
    const origin = new URL(base)
    const isLocal = localHosts.has(origin.hostname)
    const isHttps = origin.protocol === 'https:'
    const url = new URL(`/r/${encodeURIComponent(token)}`, origin).toString()
    if (!isHttps && !isLocal) return { url: null, publicReady: false, reason: 'Customer receipt links must use HTTPS.' }
    if (isLocal) return { url, publicReady: false, reason: 'This is a local development link and will not work on a customer’s device.' }
    return { url, publicReady: true, reason: '' }
  } catch {
    return { url: null, publicReady: false, reason: 'VITE_APP_URL is not a valid app URL.' }
  }
}

export function generatePublicToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

export function formatWhatsappPhone(phone: string | null) {
  if (!phone) return ''
  const trimmed = phone.trim()
  let digits = trimmed.replace(/\D/g, '')
  if (trimmed.startsWith('00')) digits = digits.replace(/^00/, '')
  if (digits.startsWith('2330') && digits.length === 13) return `233${digits.slice(4)}`
  if (digits.startsWith('233')) return digits
  if (digits.length === 10 && digits.startsWith('0')) return `233${digits.slice(1)}`
  if (digits.length === 9) return `233${digits}`
  return digits.length >= 11 ? digits : ''
}

export function whatsapp(r: Receipt, publicUrl?: string | null, settings?: Partial<Settings>) {
  const phone = formatWhatsappPhone(r.customer_phone)
  const recipient = phone ? `/${phone}` : ''
  return `https://wa.me${recipient}?text=${encodeURIComponent(whatsappMessage(r, publicUrl, settings))}`
}

export function whatsappMessage(r: Receipt, publicUrl?: string | null, settings?: Partial<Settings>) {
  const businessName = settings?.business_name?.trim() || 'Swift Receipt'
  const tagline = resolveOrgTagline(settings || {})
  return [
    `Hello ${r.customer_name},`,
    '',
    `Thank you for choosing ${businessName}.`,
    '',
    `Your receipt ${r.receipt_number} is ready.`,
    ...(publicUrl ? ['', 'You can view and download your receipt using the link below:', publicUrl] : ['', 'I’ll send your receipt as a PDF in this chat.']),
    '',
    'We appreciate your business.',
    '',
    businessName.toUpperCase(),
    tagline,
  ].join('\n')
}

type LogoPng = { data: string; width: number; height: number }

async function renderSvgToPng(source: string, targetPixels = 600): Promise<LogoPng> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  const objectUrl = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not load the business logo.'))
      image.src = objectUrl
    })
    const ratio = image.naturalWidth / image.naturalHeight || 1
    const width = ratio >= 1 ? targetPixels : Math.round(targetPixels * ratio)
    const height = ratio >= 1 ? Math.round(targetPixels / ratio) : targetPixels
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare the receipt logo.')
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    return { data: canvas.toDataURL('image/png'), width, height }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

async function fetchSvg(path: string) {
  const response = await fetch(path)
  if (!response.ok) throw new Error('Could not load the receipt brand asset.')
  return response.text()
}

async function loadLogo(settings: Settings): Promise<{ logo: LogoPng; svgSource: string | null }> {
  if (settings.logo_url) {
    try {
      const response = await fetch(settings.logo_url, { mode: 'cors' })
      if (response.ok && response.headers.get('content-type')?.includes('svg')) {
        const svgText = await response.text()
        return { logo: await renderSvgToPng(svgText), svgSource: svgText }
      }
      if (response.ok) {
        const image = new Image()
        image.crossOrigin = 'anonymous'
        const objectUrl = URL.createObjectURL(await response.blob())
        try {
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve()
            image.onerror = () => reject(new Error('Could not load the business logo.'))
            image.src = objectUrl
          })
          const ratio = image.naturalWidth / image.naturalHeight || 1
          const width = ratio >= 1 ? 600 : Math.round(600 * ratio)
          const height = ratio >= 1 ? Math.round(600 / ratio) : 600
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const context = canvas.getContext('2d')
          if (!context) throw new Error('Could not prepare the business logo.')
          context.drawImage(image, 0, 0, width, height)
          return { logo: { data: canvas.toDataURL('image/png'), width, height }, svgSource: null }
        } finally {
          URL.revokeObjectURL(objectUrl)
        }
      }
    } catch {
      // Fall back to org default SVG cleanly.
    }
  }

  if (isBaidenCleansSettings(settings)) {
    const svg = await fetchSvg('/brand/baiden-cleans-icon.svg')
    return { logo: await renderSvgToPng(svg), svgSource: svg }
  }

  const monogram = resolveOrgMonogramSvg(settings.business_name || 'SR')
  return { logo: await renderSvgToPng(monogram), svgSource: monogram }
}

async function renderCediGlyph() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="150" viewBox="0 0 120 150"><text x="4" y="126" font-family="Arial Unicode MS, Noto Sans, Arial, sans-serif" font-size="132" fill="#25354b">₵</text></svg>`
  return renderSvgToPng(svg, 150)
}

function addCediAmount(doc: any, value: number, right: number, y: number, glyph: string, fontSize = 10) {
  const amount = formatGhsNumber(value)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(fontSize)
  const ghWidth = doc.getTextWidth('GH')
  const amountWidth = doc.getTextWidth(amount)
  const symbolWidth = 3.3
  const gap = 0.35
  const x = right - ghWidth - gap - symbolWidth - gap - amountWidth
  doc.text('GH', x, y)
  doc.addImage(glyph, 'PNG', x + ghWidth + gap, y - 3.35, symbolWidth, 3.8, 'cedi-glyph', 'FAST')
  doc.text(amount, x + ghWidth + gap + symbolWidth + gap, y)
}

export async function createReceiptPdfFile(r: Receipt, s: Settings) {
  const businessName = s.business_name?.trim() || 'Swift Receipt'
  const tagline = resolveOrgTagline(s)
  const [{ jsPDF }, { logo, svgSource }, cedi] = await Promise.all([
    import('jspdf'),
    loadLogo(s),
    renderCediGlyph(),
  ])

  const watermark = svgSource
    ? await renderSvgToPng(svgSource.replace('<svg ', '<svg opacity="0.055" '), 420)
    : null

  const doc = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
  const pageWidth = 210
  const pageHeight = 297
  const left = 18
  const right = 176
  const contentWidth = right - left
  let page = 1

  const drawPageHeader = (continued = false) => {
    doc.setFillColor(255, 255, 255)
    doc.rect(0, 0, pageWidth, pageHeight, 'F')
    doc.addImage(logo.data, 'PNG', left, 8, 13 * logo.width / logo.height, 13, 'org-logo', 'FAST')
    doc.setTextColor(45, 55, 72)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text(businessName, left + 17, 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(104, 116, 135)
    doc.text(tagline, left + 17, 19)

    const contactLines = [s.phone, s.email, s.address, s.website].filter((value): value is string => Boolean(value?.trim()))
    doc.setFontSize(6.6)
    doc.setTextColor(78, 91, 111)
    let contactY = 8
    for (const contact of contactLines) {
      const lines = doc.splitTextToSize(contact, 73)
      for (const line of lines) {
        doc.text(line, 103, contactY)
        contactY += 2.9
      }
    }
    doc.setDrawColor(220, 226, 235)
    doc.setLineWidth(0.35)
    doc.line(left, 34, right, 34)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(20)
    doc.setTextColor(45, 55, 72)
    doc.text(continued ? 'RECEIPT · CONTINUED' : 'RECEIPT', left, 46)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.text(r.receipt_number, right, 43, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(104, 116, 135)
    doc.text(`Issued ${new Date(r.created_at).toLocaleDateString('en-GB')}`, right, 48, { align: 'right' })
    doc.setDrawColor(220, 226, 235)
    doc.line(left, 53, right, 53)

    if (watermark) {
      doc.addImage(watermark.data, 'PNG', 181, 116, 10, 10 * watermark.height / watermark.width, 'org-watermark', 'FAST')
    }
  }

  const drawFooter = () => {
    doc.setDrawColor(228, 232, 239)
    doc.setLineWidth(0.3)
    doc.line(left, 282, right, 282)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(118, 130, 148)
    doc.text(`${businessName} · ${tagline}`, left, 288)
    doc.text(`Page ${page}`, right, 288, { align: 'right' })
  }

  const nextPage = () => {
    drawFooter()
    doc.addPage()
    page += 1
    drawPageHeader(true)
    return 64
  }

  const addWrapped = (text: string, x: number, y: number, maxWidth: number, size = 9, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(58, 70, 89)
    const lines = doc.splitTextToSize(text || '—', maxWidth) as string[]
    for (const line of lines) {
      if (y > 264) y = nextPage()
      doc.text(line, x, y)
      y += size * 0.48
    }
    return y
  }

  const addSectionLabel = (title: string, x: number, y: number) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(23, 70, 200)
    doc.text(title.toUpperCase(), x, y)
  }

  drawPageHeader()
  const gap = 8
  const columnWidth = (contentWidth - gap) / 2
  const rightColumn = left + columnWidth + gap
  addSectionLabel('Customer information', left, 64)
  addSectionLabel('Service information', rightColumn, 64)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(45, 55, 72)
  const customerEnd = addWrapped(r.customer_name, left, 72, columnWidth, 11, 'bold') + 1
  let customerY = customerEnd
  for (const value of [r.customer_phone, r.customer_email, r.customer_address]) {
    if (value) customerY = addWrapped(value, left, customerY, columnWidth, 8.5) + 0.5
  }

  let serviceY = addWrapped(r.service_type, rightColumn, 72, columnWidth, 11, 'bold') + 1
  serviceY = addWrapped(r.service_description, rightColumn, serviceY, columnWidth, 8.5) + 0.5
  if (r.service_location) serviceY = addWrapped(`Location: ${r.service_location}`, rightColumn, serviceY, columnWidth, 8.5) + 0.5
  if (r.service_date) serviceY = addWrapped(`Service date: ${new Date(`${r.service_date}T00:00:00`).toLocaleDateString('en-GB')}`, rightColumn, serviceY, columnWidth, 8.5)

  let y = Math.max(customerY, serviceY) + 7
  if (y > 250) y = nextPage()
  doc.setDrawColor(228, 232, 239)
  doc.line(left, y - 3, right, y - 3)
  addSectionLabel('Payment summary', left, y + 4)
  y += 11

  const rows: [string, number | string, boolean][] = [
    ['Total service amount', Number(r.total_amount), false],
    ['Amount paid', Number(r.amount_paid), false],
    ['Outstanding balance', Number(r.outstanding_balance), true],
    ['Payment method', r.payment_method, false],
    ['Payment status', r.payment_status, false],
  ]
  rows.forEach(([label, value, emphasized], index) => {
    if (y > 257) y = nextPage() + 3
    if (emphasized) {
      doc.setFillColor(244, 247, 253)
      doc.roundedRect(left, y - 6, contentWidth, 10, 1.5, 1.5, 'F')
    } else if (index % 2 === 0) {
      doc.setFillColor(250, 251, 253)
      doc.rect(left, y - 5.5, contentWidth, 9, 'F')
    }
    doc.setFont('helvetica', emphasized ? 'bold' : 'normal')
    doc.setFontSize(emphasized ? 10 : 9)
    doc.setTextColor(58, 70, 89)
    doc.text(label, left + 3, y)
    if (typeof value === 'number') addCediAmount(doc, value, right - 3, y, cedi.data, emphasized ? 10 : 9)
    else {
      doc.setFont('helvetica', emphasized ? 'bold' : 'normal')
      doc.setFontSize(emphasized ? 10 : 9)
      doc.setTextColor(58, 70, 89)
      doc.text(value, right - 3, y, { align: 'right' })
    }
    y += 10
  })

  if (r.payment_date) {
    y += 2
    y = addWrapped(`Payment date: ${new Date(`${r.payment_date}T00:00:00`).toLocaleDateString('en-GB')}`, left, y, contentWidth, 8.5) + 2
  }
  if (r.additional_notes) {
    y += 4
    if (y > 255) y = nextPage()
    addSectionLabel('Additional notes', left, y)
    y += 7
    y = addWrapped(r.additional_notes, left, y, contentWidth, 8.5) + 3
  }
  if (s.footer_message) {
    y += 4
    if (y > 255) y = nextPage()
    doc.setDrawColor(228, 232, 239)
    doc.line(left, y, right, y)
    y += 7
    y = addWrapped(s.footer_message, left, y, contentWidth - 25, 8) + 2
  }

  drawFooter()
  const blob = doc.output('blob') as Blob
  const safePrefix = businessName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'Swift-Receipt'
  return new File([blob], `${safePrefix}-${r.receipt_number}.pdf`, { type: 'application/pdf' })
}

export function downloadReceiptPdf(file: File) {
  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.name
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export async function makePdf(r: Receipt, s: Settings) {
  const file = await createReceiptPdfFile(r, s)
  downloadReceiptPdf(file)
  return file
}
