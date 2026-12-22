/* eslint-disable react-refresh/only-export-components */
import { forwardRef, useEffect, useId, useRef } from 'react'
import { ChevronLeft, ChevronRight, Inbox, Loader2, TriangleAlert, X } from 'lucide-react'
import { initials, titleCase } from '../lib/format'

export const cn = (...c) => c.filter(Boolean).join(' ')

/* ------------------------------------------------------------------ buttons */
const BTN = {
  primary: 'bg-brand text-white hover:bg-brand-600 shadow-sm shadow-brand/30',
  dark: 'bg-ink text-white hover:bg-ink-3',
  outline: 'border border-line bg-white text-text hover:bg-slate-50',
  ghost: 'text-text hover:bg-slate-100',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  soft: 'bg-brand-50 text-brand-600 hover:bg-[#d9e8ff]',
}
const BTN_SIZE = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-sm' }

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading, disabled, icon: Icon, className, children, type = 'button', ...rest }, ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading}
      className={cn('inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55', BTN[variant], BTN_SIZE[size], className)}
      {...rest}>
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={size === 'sm' ? 14 : 16} /> : null}
      {children}
    </button>
  )
})

/* ------------------------------------------------------------------ forms */
const inputBase = 'w-full rounded-xl border bg-white px-3.5 text-sm text-text placeholder:text-slate-400 transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-slate-50 disabled:text-slate-500'

export function Field({ label, error, hint, required, children, className, htmlFor }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-text">
          {label}{required && <span className="text-rose-500"> *</span>}
        </label>
      )}
      {children}
      {error ? <p className="mt-1 text-xs text-rose-600" role="alert">{error}</p>
        : hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  )
}

export const Input = forwardRef(function Input({ label, error, hint, required, className, containerClass, id, ...rest }, ref) {
  const auto = useId()
  const fid = id || auto
  return (
    <Field label={label} error={error} hint={hint} required={required} className={containerClass} htmlFor={fid}>
      <input ref={ref} id={fid} aria-invalid={!!error}
        className={cn(inputBase, 'h-11', error ? 'border-rose-400' : 'border-line', className)} {...rest} />
    </Field>
  )
})

export const Textarea = forwardRef(function Textarea({ label, error, hint, required, className, containerClass, id, rows = 4, ...rest }, ref) {
  const auto = useId()
  const fid = id || auto
  return (
    <Field label={label} error={error} hint={hint} required={required} className={containerClass} htmlFor={fid}>
      <textarea ref={ref} id={fid} rows={rows} aria-invalid={!!error}
        className={cn(inputBase, 'py-2.5', error ? 'border-rose-400' : 'border-line', className)} {...rest} />
    </Field>
  )
})

export function Select({ label, error, hint, required, className, containerClass, id, children, ...rest }) {
  const auto = useId()
  const fid = id || auto
  return (
    <Field label={label} error={error} hint={hint} required={required} className={containerClass} htmlFor={fid}>
      <select id={fid} className={cn(inputBase, 'h-11 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%236c7788%27 stroke-width=%272%27%3E%3Cpath d=%27m4 6 4 4 4-4%27/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9', error ? 'border-rose-400' : 'border-line', className)} {...rest}>
        {children}
      </select>
    </Field>
  )
}

export function Checkbox({ label, count, checked, onChange, className }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-2.5 py-1.5 text-sm text-text', className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 rounded border-slate-300 accent-ink" />
      <span className="flex-1">{label}</span>
      {count != null && <span className="text-xs text-muted">{count}</span>}
    </label>
  )
}

/* ------------------------------------------------------------------ surfaces */
export function Card({ className, children, as: Tag = 'div', ...rest }) {
  return <Tag className={cn('min-w-0 rounded-card bg-white shadow-card', className)} {...rest}>{children}</Tag>
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
      <div>
        <h2 className="text-[15px] font-semibold text-text">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-text">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const TONES = {
  slate: 'bg-slate-100 text-slate-600',
  blue: 'bg-[#e4efff] text-[#1d62d8]',
  purple: 'bg-[#f0e8ff] text-[#6a34c4]',
  green: 'bg-[#e0f7e8] text-[#1b8444]',
  orange: 'bg-[#ffeedc] text-[#b3590c]',
  red: 'bg-[#ffe6e3] text-[#c0392b]',
  teal: 'bg-[#dcf6f4] text-[#0f7f78]',
  dark: 'bg-ink text-white',
}
export function Badge({ tone = 'slate', children, className }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium', TONES[tone], className)}>{children}</span>
}

const STATUS_TONE = {
  submitted: 'slate', reviewing: 'blue', shortlisted: 'purple', interview: 'orange', offered: 'teal', hired: 'green',
  rejected: 'red', withdrawn: 'slate',
  draft: 'slate', open: 'green', paused: 'orange', closed: 'red', filled: 'purple',
  pending: 'orange', verified: 'green', in_progress: 'blue', completed: 'green', cancelled: 'slate',
}
export const STATUS_COLOR = {
  submitted: '#94a3b8', reviewing: '#2b7fff', shortlisted: '#8b5cf6', interview: '#f59e0b', offered: '#14b8a6',
  hired: '#22c55e', rejected: '#ef4444', withdrawn: '#cbd5e1',
  draft: '#94a3b8', open: '#22c55e', paused: '#f59e0b', closed: '#ef4444', filled: '#8b5cf6',
}
export function StatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status] || 'slate'}>{titleCase(status)}</Badge>
}

export function Avatar({ name, size = 36, className }) {
  return (
    <span className={cn('inline-grid shrink-0 place-items-center rounded-full bg-brand-50 font-semibold text-brand-600', className)}
      style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

/** Company "logo" tile: tinted square with the company initial (we hold no logo data). */
const TILE = ['bg-[#e4efff] text-[#1d62d8]', 'bg-[#ffeedc] text-[#b3590c]', 'bg-[#e0f7e8] text-[#1b8444]', 'bg-[#f0e8ff] text-[#6a34c4]', 'bg-[#ffe6e3] text-[#c0392b]', 'bg-[#dcf6f4] text-[#0f7f78]']
export function CompanyTile({ name = '', size = 48 }) {
  const tone = TILE[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TILE.length]
  const letters = name.replace(/^(Demo )?Company\s*/i, '').trim() || name
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-xl font-semibold', tone)} style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">
      {(letters[0] || name[0] || '?').toUpperCase()}
    </span>
  )
}

/* ------------------------------------------------------------------ states */
export function Spinner({ className }) { return <Loader2 className={cn('animate-spin text-brand', className)} size={22} /> }

export function Loading({ label = 'Loading…', className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted', className)} role="status">
      <Spinner />{label}
    </div>
  )
}

export function Skeleton({ className }) { return <div className={cn('animate-pulse rounded-lg bg-slate-200/70', className)} /> }

export function EmptyState({ icon: Icon = Inbox, title, message, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Icon size={26} /></span>
      <h3 className="text-base font-semibold text-text">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-sm text-muted">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-500"><TriangleAlert size={26} /></span>
      <h3 className="text-base font-semibold text-text">We couldn’t load this</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{error?.message || 'Something went wrong.'}</p>
      {onRetry && <Button variant="outline" className="mt-5" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

/** Handles the loading / error / ready branches for an useAsync() result. */
export function Async({ state, children, skeleton }) {
  if (state.loading && !state.data) return skeleton || <Loading />
  if (state.error && !state.data) return <ErrorState error={state.error} onRetry={state.reload} />
  return children(state.data)
}

/* ------------------------------------------------------------------ table */
export function Table({ children, className }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
    </div>
  )
}
export const Th = ({ children, className }) => <th className={cn('whitespace-nowrap border-b border-line px-5 py-3 text-xs font-medium text-muted', className)}>{children}</th>
export const Td = ({ children, className, ...r }) => <td className={cn('border-b border-line/70 px-5 py-3.5 align-middle', className)} {...r}>{children}</td>

export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.pages <= 1) return null
  const { page, pages, total, per_page: per } = pagination
  const from = (page - 1) * per + 1
  const to = Math.min(total, page * per)
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-muted">
      <span>{from}–{to} of {total.toLocaleString()}</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={14} /></Button>
        <span className="px-3 text-text">Page {page} of {pages.toLocaleString()}</span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={14} /></Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ overlays */
export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [open])
  if (!open) return null
  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }[size]
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink/55" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className={cn('relative flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-pop focus:outline-none sm:rounded-3xl', width)}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-muted hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', danger, loading, onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<>
        <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </>}>
      <p className="text-sm text-muted">{message}</p>
    </Modal>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-full bg-slate-100 p-1" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cn('whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
            value === t.value ? 'bg-ink text-white' : 'text-muted hover:text-text')}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function StatCard({ label, value, icon: Icon, tone = 'blue', hint }) {
  const t = { blue: 'bg-[#e4efff] text-[#1d62d8]', purple: 'bg-[#f0e8ff] text-[#6a34c4]', green: 'bg-[#e0f7e8] text-[#1b8444]', orange: 'bg-[#ffeedc] text-[#b3590c]', red: 'bg-[#ffe6e3] text-[#c0392b]', slate: 'bg-slate-100 text-slate-600', teal: 'bg-[#dcf6f4] text-[#0f7f78]' }[tone]
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{typeof value === 'number' ? value.toLocaleString() : value}</p>
          {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
        </div>
        {Icon && <span className={cn('grid h-10 w-10 place-items-center rounded-xl', t)}><Icon size={19} /></span>}
      </div>
    </Card>
  )
}

export function SearchInput({ icon: Icon, className, ...rest }) {
  return (
    <div className={cn('relative', className)}>
      {Icon && <Icon size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />}
      <input className={cn(inputBase, 'h-10 border-line', Icon && 'pl-10')} {...rest} />
    </div>
  )
}
