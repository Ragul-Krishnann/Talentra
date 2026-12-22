import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import { Logo } from '../components/Brand'
import NotificationBell from '../components/NotificationBell'
import { Avatar, cn } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { NAV, ROLE_LABEL } from '../lib/nav'

function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const items = NAV[user.role] || []

  const signOut = async () => {
    navigate('/', { replace: true })  // leave the protected area first so the route guard doesn't bounce to /login
    try { await logout() } catch (e) { toast.error(e.message) }
  }
  return (
    <div className="flex h-full flex-col rounded-3xl bg-ink p-4 text-white">
      <Link to="/" className="px-3 pb-6 pt-3" onClick={onNavigate} aria-label="Talentra home"><Logo /></Link>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label="Dashboard">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate}
            className={({ isActive }) => cn('flex items-center gap-3 rounded-full px-4 py-2.5 text-sm transition-colors',
              isActive ? 'bg-brand font-medium text-white' : 'text-white/65 hover:bg-white/8 hover:text-white')}>
            <Icon size={18} />{label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-6 rounded-2xl bg-ink-2 p-3">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} size={38} className="!bg-brand !text-white" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-white/50">{ROLE_LABEL[user.role]}</p>
          </div>
        </div>
        <button onClick={signOut} className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-white/15 py-2 text-sm text-white/80 hover:bg-white/10 hover:text-white">
          <LogOut size={15} />Sign out
        </button>
      </div>
    </div>
  )
}

export default function DashboardLayout() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-72 shrink-0 lg:block">
        <div className="sticky top-0 h-screen p-4 pr-0"><SidebarContent /></div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/55" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] p-3">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-5 top-5 z-10 text-white/70"><X size={20} /></button>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between bg-surface/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(true)} aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-full bg-white shadow-card lg:hidden"><Menu size={18} /></button>
            <p className="hidden text-sm text-muted sm:block">Signed in as <span className="font-medium text-text">{user.email}</span></p>
          </div>
          <NotificationBell />
        </header>
        <main className="px-4 pb-12 pt-2 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
