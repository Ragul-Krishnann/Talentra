import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { Logo } from '../components/Brand'
import { Button, cn } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { ROLE_HOME } from '../lib/nav'

const LINKS = [
  { to: '/jobs', label: 'Find jobs' },
  { to: '/spotlight', label: 'Spotlight' },
  { to: '/#employers', label: 'For employers' },
  { to: '/#recruiters', label: 'For recruiters' },
  { to: '/#about', label: 'About us' },
]

export function NavBar() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const { pathname, hash } = useLocation()
  const active = (to) => to.includes('#') ? pathname === '/' && hash === to.slice(1) : pathname.startsWith(to)
  return (
    <header className="relative z-20">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link to="/" aria-label="Talentra home"><Logo /></Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to}
              className={cn('relative px-4 py-2 text-sm transition-colors', active(l.to) ? 'text-brand' : 'text-white/70 hover:text-white')}>
              {active(l.to) && <span className="absolute -top-[14px] left-3 right-3 h-0.5 rounded-b bg-brand" />}
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <Link to={ROLE_HOME[user.role] || '/'}><Button size="md">Go to dashboard</Button></Link>
          ) : (
            <>
              <Link to="/login" className="px-3 py-2 text-sm font-medium text-white/80 hover:text-white">Sign in</Link>
              <Link to="/register"><Button size="md">Get started</Button></Link>
            </>
          )}
        </div>
        <button className="grid h-10 w-10 place-items-center rounded-full text-white hover:bg-white/10 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <div className="absolute inset-x-3 top-[68px] z-30 rounded-2xl bg-ink-2 p-3 shadow-pop md:hidden">
          {LINKS.map((l) => <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 text-sm text-white/85 hover:bg-white/10">{l.label}</Link>)}
          <div className="mt-2 grid gap-2 border-t border-white/10 pt-3">
            {user ? <Link to={ROLE_HOME[user.role] || '/'} onClick={() => setOpen(false)}><Button className="w-full">Go to dashboard</Button></Link>
              : <><Link to="/login" onClick={() => setOpen(false)}><Button variant="outline" className="w-full">Sign in</Button></Link>
                <Link to="/register" onClick={() => setOpen(false)}><Button className="w-full">Get started</Button></Link></>}
          </div>
        </div>
      )}
    </header>
  )
}

export function Footer() {
  return (
    <footer className="mt-16 bg-ink text-white/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed">Talentra brings candidates, employers and recruiters together so good people and good jobs find each other faster.</p>
        </div>
        <FooterCol title="Candidates" links={[['Find jobs', '/jobs'], ['Create profile', '/register'], ['Sign in', '/login']]} />
        <FooterCol title="Employers" links={[['Post a job', '/register'], ['Review applicants', '/login'], ['Company profile', '/login']]} />
        <FooterCol title="Company" links={[['About us', '/#about'], ['Contact', '/#contact'], ['Recruiters', '/#recruiters']]} />
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/45">© {new Date().getFullYear()} Talentra. All rights reserved.</div>
    </footer>
  )
}
function FooterCol({ title, links }) {
  return (
    <div>
      <p className="text-sm font-medium text-white">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map(([label, to]) => <li key={label}><Link to={to} className="hover:text-white">{label}</Link></li>)}
      </ul>
    </div>
  )
}

/** Public pages: dark hero block (nav + optional hero) on a light canvas, then footer. */
export default function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Outlet />
    </div>
  )
}
export { NavLink }
