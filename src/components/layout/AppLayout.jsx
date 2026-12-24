import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../contexts/ToastContext'
import BrandLogo from '../common/BrandLogo'
import ProfileModal from './ProfileModal'

export default function AppLayout() {
  const { profile, role, isOwner, canViewReports, canRecordPayment, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, show: true },
    { to: '/receipts', label: 'Receipts', icon: FileText, show: true },
    { to: '/payments', label: 'Payments', icon: CreditCard, show: true },
    { to: '/clients', label: 'Clients', icon: Users, show: true },
    { to: '/properties', label: 'Properties', icon: Building2, show: true },
    { to: '/staff', label: 'Staff', icon: UserCheck, show: isOwner },
    { to: '/reports', label: 'Reports', icon: BarChart3, show: canViewReports },
    { to: '/settings', label: 'Settings', icon: Settings, show: isOwner },
  ].filter((item) => item.show)

  const handleSignOut = async () => {
    try {
      await signOut()
      navigate('/login')
    } catch (err) {
      toast.error(err.message || 'Sign out failed.')
    }
  }

  const SidebarContent = ({ onNavigate }) => (
    <div className="flex h-full flex-col bg-[#0A2E57] text-slate-100">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <BrandLogo dark />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => onNavigate?.()}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-l-[3px] border-[#CB8C37] bg-white/15 text-white shadow-sm'
                    : 'border-l-[3px] border-transparent text-slate-200/85 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      <div className="border-t border-white/10 bg-[#061E3A]/60 p-3">
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            setProfileOpen(true)
          }}
          className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-white/10"
        >
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#CB8C37]/50 bg-[#0D325C]">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt={profile.full_name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-200">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{profile?.full_name}</p>
            <p className="truncate text-[11px] font-semibold text-[#CB8C37]">{role}</p>
          </div>
        </button>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-slate-200/85 hover:bg-white/10 hover:text-rose-200"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#f6f8fb]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-[#061E3A] lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#061E3A]/70"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-slate-200 p-2 text-[#0A2E57] hover:bg-[#f0f4f9] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="lg:hidden">
              <BrandLogo size="sm" />
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              <span className="h-2 w-2 rounded-full bg-[#AF6F1F]" />
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0A2E57]/80">
                BrillaAgency • Rooms & Hostels Management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {canRecordPayment && (
              <button
                type="button"
                onClick={() => navigate('/payments?new=1')}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0A2E57] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0D3A6E]"
              >
                <Plus className="h-3.5 w-3.5 text-[#CB8C37]" />
                <span className="hidden sm:inline">Issue Receipt</span>
                <span className="sm:hidden">Receipt</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#bacde4] hover:bg-[#f0f4f9]/50"
            >
              <div className="h-6 w-6 overflow-hidden rounded-full bg-[#f0f4f9]">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.full_name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#0A2E57]">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
              <span className="hidden max-w-[140px] truncate font-semibold text-[#0A2E57] sm:inline">
                {profile?.full_name}
              </span>
              <span className="rounded bg-[#fcf7ef] px-1.5 py-0.5 text-[10px] font-bold text-[#8f5815] ring-1 ring-[#eed4ad]">
                {role}
              </span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  )
}
