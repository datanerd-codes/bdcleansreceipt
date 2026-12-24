export function formatDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function toInputDate(date = new Date()) {
  const d = new Date(date)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getGreeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function getDateRangeBounds(preset, customStart = '', customEnd = '') {
  const now = new Date()
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)

  if (preset === 'today') {
    return { start: startOfToday, end: endOfToday }
  }
  if (preset === 'week') {
    const day = startOfToday.getDay()
    const diffToMon = day === 0 ? 6 : day - 1
    const start = new Date(startOfToday)
    start.setDate(start.getDate() - diffToMon)
    return { start, end: endOfToday }
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0)
    return { start, end: endOfToday }
  }
  if (preset === 'quarter') {
    const start = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0)
    return { start, end: endOfToday }
  }
  if (preset === 'year') {
    const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0)
    return { start, end: endOfToday }
  }
  if (preset === 'custom') {
    const start = customStart ? new Date(`${customStart}T00:00:00`) : new Date(2020, 0, 1)
    const end = customEnd ? new Date(`${customEnd}T23:59:59.999`) : endOfToday
    return { start, end }
  }
  return { start: new Date(2020, 0, 1), end: endOfToday }
}
