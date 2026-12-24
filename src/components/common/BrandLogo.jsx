import { useCompany } from '../../contexts/CompanyContext'

export default function BrandLogo({ size = 'md', showName = true, dark = false }) {
  const { company, logoUrl } = useCompany()
  const boxSize =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9'

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`${boxSize} flex shrink-0 items-center justify-center overflow-hidden rounded-md border ${
          dark ? 'border-white/15 bg-white/10' : 'border-slate-200 bg-white'
        }`}
      >
        <img
          src={logoUrl}
          alt={company.company_name || 'BrillaAgency'}
          className="h-full w-full object-contain p-0.5"
        />
      </div>
      {showName && (
        <div className="min-w-0">
          <p
            className={`truncate text-sm font-semibold tracking-tight ${
              dark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {company.company_name || 'BrillaAgency'}
          </p>
          <p className={`truncate text-[11px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Real Estate Finance
          </p>
        </div>
      )}
    </div>
  )
}
