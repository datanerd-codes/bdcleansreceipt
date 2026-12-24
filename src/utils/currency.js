const CURRENCY_SYMBOLS = {
  GHS: 'GH₵',
  USD: '$',
  EUR: '€',
  GBP: '£',
}

export function formatCurrency(value, currency = 'GHS') {
  const num = Number(value || 0)
  const safe = Number.isFinite(num) ? num : 0
  const symbol = CURRENCY_SYMBOLS[currency] || 'GH₵'
  const formatted = new Intl.NumberFormat('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe))
  return `${safe < 0 ? '-' : ''}${symbol} ${formatted}`
}

export function formatCompactCurrency(value, currency = 'GHS') {
  const num = Number(value || 0)
  const safe = Number.isFinite(num) ? num : 0
  const symbol = CURRENCY_SYMBOLS[currency] || 'GH₵'
  if (Math.abs(safe) >= 1_000_000) {
    return `${symbol} ${(safe / 1_000_000).toFixed(2)}M`
  }
  if (Math.abs(safe) >= 1_000) {
    return `${symbol} ${(safe / 1_000).toFixed(1)}K`
  }
  return formatCurrency(safe, currency)
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
]
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const SCALES = ['', 'Thousand', 'Million', 'Billion']

function chunkToWords(num) {
  const parts = []
  const hundreds = Math.floor(num / 100)
  const rem = num % 100
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`)
  if (rem > 0) {
    if (rem < 20) parts.push(ONES[rem])
    else {
      const t = Math.floor(rem / 10)
      const o = rem % 10
      parts.push(o > 0 ? `${TENS[t]}-${ONES[o]}` : TENS[t])
    }
  }
  return parts.join(' ')
}

function integerToWords(n) {
  if (n === 0) return 'Zero'
  const groups = []
  let temp = n
  let scaleIdx = 0
  while (temp > 0 && scaleIdx < SCALES.length) {
    const chunk = temp % 1000
    if (chunk > 0) {
      const label = SCALES[scaleIdx]
      groups.unshift(label ? `${chunkToWords(chunk)} ${label}` : chunkToWords(chunk))
    }
    temp = Math.floor(temp / 1000)
    scaleIdx += 1
  }
  return groups.join(' ')
}

const CURRENCY_WORD_NAMES = {
  GHS: { major: 'Ghana Cedis', minor: 'Pesewas' },
  USD: { major: 'US Dollars', minor: 'Cents' },
  EUR: { major: 'Euros', minor: 'Cents' },
  GBP: { major: 'Pounds Sterling', minor: 'Pence' },
}

export function amountToWords(amount, currency = 'GHS') {
  const num = Math.max(0, Number(amount || 0))
  const whole = Math.floor(num)
  const cents = Math.round((num - whole) * 100)
  const adjustedWhole = cents === 100 ? whole + 1 : whole
  const adjustedCents = cents === 100 ? 0 : cents
  const names = CURRENCY_WORD_NAMES[currency] || CURRENCY_WORD_NAMES.GHS

  const majorWords = `${integerToWords(adjustedWhole)} ${names.major}`
  if (adjustedCents > 0) {
    return `${majorWords} and ${integerToWords(adjustedCents)} ${names.minor} Only`
  }
  return `${majorWords} Only`
}
