import { LoaderCircle } from 'lucide-react'

export default function LoadingState({ label = 'Loading BrillaAgency records...' }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-2.5 text-slate-500">
      <LoaderCircle className="h-6 w-6 animate-spin text-slate-700" />
      <p className="text-xs font-medium">{label}</p>
    </div>
  )
}
