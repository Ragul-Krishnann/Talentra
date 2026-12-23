import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import GoogleSignIn from '../../components/GoogleSignIn'
import { Eye, EyeOff } from 'lucide-react'
import { Logo, Sparkle } from '../../components/Brand'
import { Button, Input, cn } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useTitle } from '../../lib/hooks'
import { ROLE_HOME } from '../../lib/nav'

function AuthFrame({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col">
        <Link to="/"><Logo /></Link>
        <div className="mt-auto max-w-md">
          <Sparkle size={54} className="text-brand" />
          <p className="mt-6 text-4xl font-medium leading-tight tracking-tight">One place for candidates, employers and recruiters.</p>
          <p className="mt-4 text-sm leading-relaxed text-white/55">Search live jobs, manage applicants and keep every hiring step visible to the people who need it.</p>
        </div>
      </aside>
      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-8 inline-block lg:hidden"><Logo dark={false} /></Link>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mb-7 mt-2 text-sm text-muted">{subtitle}</p>
          {children}
          <div className="mt-6 text-center text-sm text-muted">{footer}</div>
        </div>
      </main>
    </div>
  )
}

export function Login() {
  useTitle('Sign in')
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={ROLE_HOME[user.role] || '/'} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const u = await login(form.email, form.password)
      const dest = state?.from && !state.from.startsWith('/login') ? state.from : ROLE_HOME[u.role] || '/'
      navigate(dest, { replace: true })
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
return (
  <AuthFrame
    title="Welcome back"
    subtitle="Sign in to continue to your Talentra dashboard."
    footer={
      <>
        New to Talentra?{" "}
        <Link
          to="/register"
          className="font-medium text-brand-600 hover:underline"
        >
          Create an account
        </Link>
      </>
    }
  >
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      <Input
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={form.email}
        onChange={(e) => setForm({ ...form, email: e.target.value })}
        placeholder="you@company.com"
      />

      <div className="relative">
        <Input
          label="Password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="pr-11"
        />

        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-3 top-[38px] text-slate-400 hover:text-text"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={busy}
        disabled={!form.email || !form.password}
      >
        Sign in
      </Button>
    </form>

    {/* Google button below Sign in */}
    <div className="mt-4">
      <GoogleSignIn />
    </div>
  </AuthFrame>
)
}

export function Register() {
  useTitle('Create account')
  const { user, register } = useAuth()
  const navigate = useNavigate()
  const [role, setRole] = useState('candidate')
  const [f, setF] = useState({ email: '', password: '', first_name: '', last_name: '', phone: '', location: '', company_name: '', industry: '', website: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  if (user) return <Navigate to={ROLE_HOME[user.role] || '/'} replace />

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const err = (k) => errors[k] || errors[`profile.${k}`]

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErrors({})
    const profile = role === 'candidate'
      ? { first_name: f.first_name, last_name: f.last_name, phone: f.phone, location: f.location }
      : { company_name: f.company_name, industry: f.industry, website: f.website, location: f.location }
    try {
      const u = await register({ email: f.email, password: f.password, role, profile })
      toast.success('Welcome to Talentra!')
      navigate(ROLE_HOME[u.role], { replace: true })
    } catch (e2) {
      setErrors(e2.fieldErrors || {})
      if (!Object.keys(e2.fieldErrors || {}).length) toast.error(e2.message)
    } finally { setBusy(false) }
  }

  return (
    <AuthFrame title="Create your account" subtitle="Join as a candidate looking for work or an employer who’s hiring."
      footer={<>Already have an account? <Link to="/login" className="font-medium text-brand-600 hover:underline">Sign in</Link></>}>
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-slate-100 p-1" role="tablist">
        {[['candidate', 'I’m a candidate'], ['employer', 'I’m an employer']].map(([v, l]) => (
          <button key={v} type="button" role="tab" aria-selected={role === v} onClick={() => { setRole(v); setErrors({}) }}
            className={cn('rounded-full py-2 text-sm font-medium transition-colors', role === v ? 'bg-ink text-white' : 'text-muted')}>{l}</button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
  {role === 'candidate' ? (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input label="First name" required value={f.first_name} onChange={set('first_name')} error={err('first_name')} autoComplete="given-name" />
      <Input label="Last name" value={f.last_name} onChange={set('last_name')} error={err('last_name')} autoComplete="family-name" />
      <Input label="Phone" type="tel" value={f.phone} onChange={set('phone')} error={err('phone')} autoComplete="tel" />
      <Input label="City" value={f.location} onChange={set('location')} error={err('location')} autoComplete="address-level2" />
    </div>
  ) : (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input label="Company name" required containerClass="sm:col-span-2" value={f.company_name} onChange={set('company_name')} error={err('company_name')} autoComplete="organization" />
      <Input label="Industry" value={f.industry} onChange={set('industry')} error={err('industry')} />
      <Input label="City" value={f.location} onChange={set('location')} error={err('location')} />
      <Input label="Website" containerClass="sm:col-span-2" placeholder="https://" value={f.website} onChange={set('website')} error={err('website')} />
    </div>
  )}

  <Input label="Work email" type="email" required autoComplete="email" value={f.email} onChange={set('email')} error={errors.email} />

  <Input label="Password" type="password" required autoComplete="new-password" value={f.password} onChange={set('password')} error={errors.password} hint="At least 8 characters, with a letter and a number." />

  <Button type="submit" size="lg" className="w-full" loading={busy}>
    Create account
  </Button>
</form>

<div className="mt-4">
  <GoogleSignIn role={role} />
</div>
    </AuthFrame>
  )
}

export function NotFound() {
  useTitle('Page not found')
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <Sparkle size={36} className="mx-auto text-brand" />
        <h1 className="mt-5 text-3xl font-semibold">We can’t find that page</h1>
        <p className="mt-2 text-muted">The link may be old, or the page may have moved.</p>
        <div className="mt-6 flex justify-center gap-2"><Link to="/"><Button>Back to home</Button></Link><Link to="/jobs"><Button variant="outline">Browse jobs</Button></Link></div>
      </div>
    </div>
  )
}
