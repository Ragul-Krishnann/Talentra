import { useEffect, useRef, useState } from 'react'
import { post } from '../lib/api'
import { ROLE_HOME } from '../lib/nav'
import { Input, Button } from './ui'

let loader
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!loader) loader = new Promise((resolve,reject)=>{
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = resolve
    script.onerror = () => {
      loader = null
      reject(new Error('Google sign-in could not load. Refresh or use your password.'))
    }
    document.head.appendChild(script)
  })
  return loader
}

export default function GoogleSignIn({ role }) {
  const button = useRef(null)
  const dialog = useRef(null)
  const credential = useRef('')
  const [step,setStep] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [ready,setReady] = useState(false)
  const [kind,setKind] = useState('candidate')
  const [restart,setRestart] = useState(0)

  async function finish(body) {
    setBusy(true)
    setError('')
    try {
      const result = await post('/auth/google',{ credential:credential.current,...body })
      if (result.step === 'done') {
        credential.current = ''
        window.location.replace(ROLE_HOME[result.role] || '/')
        return
      }
      setStep(result)
      if (!dialog.current.open) dialog.current.showModal()
    } catch (err) {
      setError(Object.values(err.fieldErrors || {})[0] || err.message)
    } finally { setBusy(false) }
  }

  useEffect(()=>{
    let active = true
    const target = button.current
    const timer = setTimeout(async ()=>{
      try {
        const config = await post('/auth/google/start')
        if (!active || !config.enabled) return
        await loadGoogle()
        if (!active) return
        const google = window.google.accounts.id
        google.initialize({
          client_id:config.client_id, nonce:config.nonce,
          callback: response=>{
            if (!active) return
            credential.current=response.credential
            setKind(role || 'candidate')
            finish({})
          }
        })
        google.renderButton(target,{theme:'outline',size:'large',shape:'pill',
          text:role?'signup_with':'signin_with',width:Math.min(400,target.clientWidth)})
        setReady(true)
      } catch (err) { if (active) setError(err.message) }
    },50)
    return ()=>{ active=false;clearTimeout(timer);target.replaceChildren() }
  },[role,restart])

  function cancel() {
    dialog.current.close()
    credential.current=''
    setStep(null);setError('');setRestart(n=>n+1)
  }

  function submit(event) {
    event.preventDefault()
    const values=Object.fromEntries(new FormData(event.currentTarget))
    if (step.step==='link') finish({action:'link',password:values.password})
    else finish({action:'signup',role:kind,profile:values})
  }

  return <>
    <div className="flex w-full justify-center" ref={button}/>
    {busy && !step && <p role="status">Checking Google account…</p>}
    {error && !step && <p role="alert" className="my-3 text-sm text-rose-700">{error}</p>}
    {ready && <div className="my-4 text-center text-xs text-muted">or use email and password</div>}
    <dialog ref={dialog} aria-label="Complete Google sign-in" className="m-auto w-full max-w-md rounded-3xl p-7 backdrop:bg-slate-950/50"
      onCancel={e=>{e.preventDefault();if(!busy) cancel()}}>
      {step && <form onSubmit={submit} className="space-y-4">
        <h2 className="text-xl font-semibold">{step.step==='link'?'Link your Google account':'Finish creating your account'}</h2>
        <p className="break-all text-sm text-muted">{step.email}</p>
        {step.step==='link' ? <>
          <p className="text-sm">This email already has a Talentra account. Confirm its password once to enable Google sign-in.</p>
          <Input label="Talentra password" name="password" type="password" autoComplete="current-password" required/>
        </> : <>
          <label className="block text-sm">Account type
            <select className="mt-2 w-full rounded-xl border border-line p-3" value={kind} onChange={e=>setKind(e.target.value)}>
              <option value="candidate">Candidate</option><option value="employer">Employer</option>
            </select>
          </label>
          {kind==='candidate'?<>
            <Input label="First name" name="first_name" defaultValue={step.first || ''} required maxLength={100}/>
            <Input label="Last name" name="last_name" defaultValue={step.last || ''} maxLength={100}/>
          </>:<Input label="Company name" name="company_name" required maxLength={200}/>}
        </>}
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <Button type="submit" loading={busy}>{step.step==='link'?'Link and sign in':'Create account'}</Button>
        <button type="button" disabled={busy} className="ml-4 text-sm" onClick={cancel}>Cancel</button>
      </form>}
    </dialog>
  </>
}
