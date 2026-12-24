import { STATUS_BADGE_MAP } from '../../utils/constants'

export default function Badge({ value, label, className = '' }) {
  const style = STATUS_BADGE_MAP[value] || 'bg-slate-100 text-slate-700 border-slate-200'
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style} ${className}`}
    >
      {label || value}
    </span>
  )
}
