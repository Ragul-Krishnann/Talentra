import { useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { get, post } from '../lib/api'
import { timeAgo } from '../lib/format'
import { cn } from './ui'

export default function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState({ notifications: [], unread: 0 })
  const [loaded, setLoaded] = useState(false)
  const box = useRef(null)

  const load = () => get('/notifications', { per_page: 8 }).then((d) => { setData(d); setLoaded(true) }).catch(() => setLoaded(true))

  useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (!open) return
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const markAll = async () => { await post('/notifications/read'); load() }

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen((o) => !o)} aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`} aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-full bg-ink text-white hover:bg-ink-3">
        <Bell size={18} />
        {data.unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-ink bg-brand" />}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">Notifications</p>
            {data.unread > 0 && <button onClick={markAll} className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"><CheckCheck size={14} />Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {!loaded ? <p className="p-6 text-center text-sm text-muted">Loading…</p>
              : data.notifications.length === 0 ? <p className="p-8 text-center text-sm text-muted">You’re all caught up.</p>
                : data.notifications.map((n) => (
                  <div key={n.id} className={cn('border-b border-line/70 px-4 py-3 last:border-0', !n.is_read && 'bg-brand-50/60')}>
                    <p className="text-sm font-medium">{n.title}</p>
                    <p className="mt-0.5 text-sm text-muted">{n.message}</p>
                    <p className="mt-1 text-xs text-slate-400">{timeAgo(n.created_at)}</p>
                  </div>
                ))}
          </div>
        </div>
      )}
    </div>
  )
}
