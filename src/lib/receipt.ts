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
  signature_url?: string | null
  signatory_name?: string | null
  signatory_title?: string | null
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
  signature_url: null,
  signatory_name: null,
  signatory_title: null,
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none"><rect width="120" height="120" rx="24" fill="#0B1220"/><text x="60" y="72" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="44" font-weight="700" fill="#FFFFFF">${initials}</text></svg>`
}

export function resolveOrgLogoSrc(s: Partial<Settings>) {
  if (s.logo_url && s.logo_url.trim()) return s.logo_url.trim()
  if (isBaidenCleansSettings(s)) return '/brand/baiden-cleans-icon.svg'
  return `data:image/svg+xml;utf8,${encodeURIComponent(resolveOrgMonogramSvg(s.business_name || 'SR'))}`
}

export async function optimizeUploadedImage(
  file: File,
  maxWidth = 480,
  maxHeight = 240
): Promise<string> {
  if (file.size > 2_500_000) {
    throw new Error('Please choose an image smaller than 2.5 MB.')
  }
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('Could not read the selected image file.'))
      img.src = objectUrl
    })
    const ratio = Math.min(maxWidth / (img.naturalWidth || 1), maxHeight / (img.naturalHeight || 1), 1)
    const w = Math.max(1, Math.round((img.naturalWidth || maxWidth) * ratio))
    const h = Math.max(1, Math.round((img.naturalHeight || maxHeight) * ratio))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Image processing is unavailable in this browser.')
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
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

type ImagePng = { data: string; width: number; height: number }

async function renderSvgToPng(source: string, targetPixels = 600): Promise<ImagePng> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  const objectUrl = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not load image asset.'))
      image.src = objectUrl
    })
    const ratio = image.naturalWidth / image.naturalHeight || 1
    const width = ratio >= 1 ? targetPixels : Math.round(targetPixels * ratio)
    const height = ratio >= 1 ? Math.round(targetPixels / ratio) : targetPixels
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare image asset.')
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    return { data: canvas.toDataURL('image/png'), width, height }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

async function loadImageUrlAsPng(imageUrl: string): Promise<{ png: ImagePng; svgSource: string | null } | null> {
  try {
    if (imageUrl.startsWith('data:image/svg+xml')) {
      const decoded = decodeURIComponent(imageUrl.split(',')[1] || '')
      return { png: await renderSvgToPng(decoded), svgSource: decoded }
    }
    const response = await fetch(imageUrl, { mode: imageUrl.startsWith('data:') ? undefined : 'cors' })
    if (!response.ok) return null
    if (response.headers.get('content-type')?.includes('svg')) {
      const svgText = await response.text()
      return { png: await renderSvgToPng(svgText), svgSource: svgText }
    }
    const image = new Image()
    image.crossOrigin = 'anonymous'
    const objectUrl = URL.createObjectURL(await response.blob())
    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('Image load error'))
        image.src = objectUrl
      })
      const ratio = image.naturalWidth / image.naturalHeight || 1
      const width = ratio >= 1 ? 600 : Math.round(600 * ratio)
      const height = ratio >= 1 ? Math.round(600 / ratio) : 600
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) return null
      context.drawImage(image, 0, 0, width, height)
      return { png: { data: canvas.toDataURL('image/png'), width, height }, svgSource: null }
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch {
    return null
  }
}

async function fetchSvg(path: string) {
  const response = await fetch(path)
  if (!response.ok) throw new Error('Could not load the receipt brand asset.')
  return response.text()
}

async function loadLogo(settings: Settings): Promise<{ logo: ImagePng; svgSource: string | null }> {
  if (settings.logo_url) {
    const loaded = await loadImageUrlAsPng(settings.logo_url)
    if (loaded) return { logo: loaded.png, svgSource: loaded.svgSource }
  }

  if (isBaidenCleansSettings(settings)) {
    const svg = await fetchSvg('/brand/baiden-cleans-icon.svg')
    return { logo: await renderSvgToPng(svg), svgSource: svg }
  }

  const monogram = resolveOrgMonogramSvg(settings.business_name || 'SR')
  return { logo: await renderSvgToPng(monogram), svgSource: monogram }
}

async function renderCediGlyph() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="150" viewBox="0 0 120 150"><text x="4" y="126" font-family="Arial Unicode MS, Noto Sans, Arial, sans-serif" font-size="132" fill="#0F172A">₵</text></svg>`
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
  const [{ jsPDF }, { logo, svgSource }, signatureRes, cedi] = await Promise.all([
    import('jspdf'),
    loadLogo(s),
    s.signature_url ? loadImageUrlAsPng(s.signature_url) : Promise.resolve(null),
    renderCediGlyph(),
  ])

  const watermark = svgSource
    ? await renderSvgToPng(svgSource.replace('<svg ', '<svg opacity="0.05" '), 420)
    : null

  const doc = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
  const pageWidth = 210
  const pageHeight = 297
  const left = 18
  const right = 180
  const contentWidth = right - left
  let page = 1

  const drawPageHeader = (continued = false) => {
    doc.setFillColor(255, 255, 255)
    doc.rect(0, 0, pageWidth, pageHeight, 'F')
    const logoH = 13
    const logoW = Math.min(28, logoH * (logo.width / logo.height))
    doc.addImage(logo.data, 'PNG', left, 10, logoW, logoH, 'org-logo', 'FAST')
    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.text(businessName, left + logoW + 4.5, 16)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(100, 116, 139)
    doc.text(tagline, left + logoW + 4.5, 21)

    const contactLines = [s.phone, s.email, s.address, s.website].filter((value): value is string => Boolean(value?.trim()))
    doc.setFontSize(7)
    doc.setTextColor(71, 85, 105)
    let contactY = 10.5
    for (const contact of contactLines) {
      const lines = doc.splitTextToSize(contact, 68)
      for (const line of lines) {
        doc.text(line, right, contactY, { align: 'right' })
        contactY += 3.1
      }
    }
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.35)
    doc.line(left, 35, right, 35)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(20)
    doc.setTextColor(15, 23, 42)
    doc.text(continued ? 'RECEIPT · CONTINUED' : 'RECEIPT', left, 47)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.text(r.receipt_number, right, 44, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.2)
    doc.setTextColor(100, 116, 139)
    doc.text(`Issued ${new Date(r.created_at).toLocaleDateString('en-GB')}`, right, 49, { align: 'right' })
    doc.setDrawColor(226, 232, 240)
    doc.line(left, 54, right, 54)

    if (watermark) {
      doc.addImage(watermark.data, 'PNG', 184, 116, 10, 10 * watermark.height / watermark.width, 'org-watermark', 'FAST')
    }
  }

  const drawFooter = () => {
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.3)
    doc.line(left, 282, right, 282)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139)
    doc.text(`${businessName} · ${tagline}`, left, 287.5)
    doc.text(`Page ${page}`, right, 287.5, { align: 'right' })
  }

  const nextPage = () => {
    drawFooter()
    doc.addPage()
    page += 1
    drawPageHeader(true)
    return 65
  }

  const addWrapped = (text: string, x: number, y: number, maxWidth: number, size = 9, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(51, 65, 85)
    const lines = doc.splitTextToSize(text || '—', maxWidth) as string[]
    for (const line of lines) {
      if (y > 260) y = nextPage()
      doc.text(line, x, y)
      y += size * 0.48
    }
    return y
  }

  const addSectionLabel = (title: string, x: number, y: number) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(29, 78, 216)
    doc.text(title.toUpperCase(), x, y)
  }

  drawPageHeader()
  const gap = 8
  const columnWidth = (contentWidth - gap) / 2
  const rightColumn = left + columnWidth + gap
  addSectionLabel('Customer information', left, 65)
  addSectionLabel('Service & payment details', rightColumn, 65)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(15, 23, 42)
  const customerEnd = addWrapped(r.customer_name, left, 73, columnWidth, 11, 'bold') + 1
  let customerY = customerEnd
  for (const value of [r.customer_phone, r.customer_email, r.customer_address]) {
    if (value) customerY = addWrapped(value, left, customerY, columnWidth, 8.5) + 0.5
  }

  let serviceY = addWrapped(r.service_type, rightColumn, 73, columnWidth, 11, 'bold') + 1
  serviceY = addWrapped(r.service_description, rightColumn, serviceY, columnWidth, 8.5) + 0.5
  if (r.service_location) serviceY = addWrapped(`Location: ${r.service_location}`, rightColumn, serviceY, columnWidth, 8.5) + 0.5
  if (r.service_date) serviceY = addWrapped(`Service date: ${new Date(`${r.service_date}T00:00:00`).toLocaleDateString('en-GB')}`, rightColumn, serviceY, columnWidth, 8.5)

  let y = Math.max(customerY, serviceY) + 8
  if (y > 246) y = nextPage()
  doc.setDrawColor(226, 232, 240)
  doc.line(left, y - 3, right, y - 3)
  addSectionLabel('Financial summary', left, y + 4)
  y += 11

  const rows: [string, number | string, boolean][] = [
    ['Total service amount', Number(r.total_amount), false],
    ['Amount paid', Number(r.amount_paid), false],
    ['Outstanding balance', Number(r.outstanding_balance), true],
    ['Payment method', r.payment_method, false],
    ['Payment status', r.payment_status, false],
  ]
  rows.forEach(([label, value, emphasized], index) => {
    if (y > 255) y = nextPage() + 3
    if (emphasized) {
      doc.setFillColor(241, 245, 249)
      doc.roundedRect(left, y - 6, contentWidth, 10, 1.5, 1.5, 'F')
    } else if (index % 2 === 0) {
      doc.setFillColor(248, 250, 252)
      doc.rect(left, y - 5.5, contentWidth, 9, 'F')
    }
    doc.setFont('helvetica', emphasized ? 'bold' : 'normal')
    doc.setFontSize(emphasized ? 10 : 9)
    doc.setTextColor(30, 41, 59)
    doc.text(label, left + 3, y)
    if (typeof value === 'number') addCediAmount(doc, value, right - 3, y, cedi.data, emphasized ? 10 : 9)
    else {
      doc.setFont('helvetica', emphasized ? 'bold' : 'normal')
      doc.setFontSize(emphasized ? 10 : 9)
      doc.setTextColor(30, 41, 59)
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
    if (y > 250) y = nextPage()
    addSectionLabel('Additional notes', left, y)
    y += 7
    y = addWrapped(r.additional_notes, left, y, contentWidth, 8.5) + 3
  }

  // Footer message + Authorised signature block
  y += 6
  if (y > 246) y = nextPage()
  doc.setDrawColor(226, 232, 240)
  doc.line(left, y, right, y)
  y += 8

  const sigLeft = right - 54
  if (signatureRes?.png) {
    const sigPng = signatureRes.png
    const maxSigW = 44
    const maxSigH = 14
    const ratio = Math.min(maxSigW / sigPng.width, maxSigH / sigPng.height)
    const sw = sigPng.width * ratio
    const sh = sigPng.height * ratio
    doc.addImage(sigPng.data, 'PNG', sigLeft + (54 - sw) / 2, y - 2, sw, sh, 'org-signature', 'FAST')
  }

  if (s.footer_message) {
    addWrapped(s.footer_message, left, y + 3, contentWidth - 62, 8.2)
  }

  const sigLineY = y + 14
  doc.setDrawColor(148, 163, 184)
  doc.line(sigLeft, sigLineY, right, sigLineY)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(30, 41, 59)
  doc.text(s.signatory_name?.trim() || 'Authorised Signatory', sigLeft + 27, sigLineY + 4.5, { align: 'center' })
  if (s.signatory_title?.trim()) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    doc.setTextColor(100, 116, 139)
    doc.text(s.signatory_title.trim(), sigLeft + 27, sigLineY + 8.5, { align: 'center' })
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
