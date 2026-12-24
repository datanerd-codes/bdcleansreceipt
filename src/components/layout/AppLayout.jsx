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
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <BrandLogo dark />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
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
                    ? 'bg-slate-800/90 text-white shadow-sm ring-1 ring-white/10'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      <div className="border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            setProfileOpen(true)
          }}
          className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left hover:bg-slate-900"
        >
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-700 bg-slate-800">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt={profile.full_name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <User className="h-4 w-4" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{profile?.full_name}</p>
            <p className="truncate text-[11px] text-amber-400/90">{role}</p>
          </div>
        </button>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-900 hover:text-rose-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 border-r border-slate-800 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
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
              className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="lg:hidden">
              <BrandLogo size="sm" />
            </div>
            <div className="hidden lg:block">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                BrillaAgency Internal Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {canRecordPayment && (
              <button
                type="button"
                onClick={() => navigate('/payments?new=1')}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Issue Receipt</span>
                <span className="sm:hidden">Receipt</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <div className="h-6 w-6 overflow-hidden rounded-full bg-slate-100">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.full_name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-500">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
              <span className="hidden max-w-[140px] truncate sm:inline">{profile?.full_name}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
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
