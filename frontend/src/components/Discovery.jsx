import { get, post } from '../lib/api'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Link, useLocation } from 'react-router-dom'

// Only hold IDs from the current search page. Never cache private profiles.
export default function Discovery({ items, path, children, busy, renderCard, onDetails }) {
  const { user } = useAuth()
  const location = useLocation()
  const scope = user ? JSON.stringify([user.id, path, location.key]) : null
  return <Queue key={scope} scope={scope} startInCards={location.pathname.endsWith('/cards')} renderCard={renderCard} onDetails={onDetails} {...{items,path,children,busy}} />
}

function Queue({items,path,children,busy,scope,startInCards,renderCard,onDetails}) {
  const [saved] = useState(() => {
    if (!scope) return null
    try { return JSON.parse(sessionStorage.getItem(scope)) } catch { return null }
  })
  const [mode, setMode] = useState(saved?.mode || (startInCards ? 'Cards' : 'Results'))
  const [history, setHistory] = useState([])
  const kind = path.includes('/candidates') ? 'candidate' : path.includes('/applicants') ? 'application' : 'job'
  const endpoint = '/discovery/' + kind
  const ids = items.map(item => item.id).join(',')
  const [ready,setReady] = useState(null)
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  const locked = busy || saving || (!!scope && ready !== ids)
  useEffect(() => {
    if (!scope) return
    let active = true
    const params = new URLSearchParams()
    for (const id of ids.split(',')) params.append('id',id)
    get(endpoint,params).then(data => {
      if (!active) return
      setHistory(data.decisions.map(row => [row.target_id,row.choice]))
      setReady(ids)
      setError('')
    }).catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  },[scope,endpoint,ids])
  const deck = useRef(null)
  useEffect(() => {
    if (scope) {
      try { sessionStorage.setItem(scope,JSON.stringify({mode})) } catch { /* storage disabled */ }
    }
  },[scope,mode,history])
  useEffect(() => {
    if (mode === 'Cards' || mode === 'Review later') deck.current?.focus({preventScroll:true})
  },[mode,history])
  const start = useRef(null)
  const choices = new Map(history)
  const later = items.filter(item => choices.get(item.id) === 'later')
  const queue = mode === 'Review later' ? later : items.filter(item => !choices.has(item.id))
  const current = queue[0]
  const button = 'rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium hover:border-blue-500 disabled:opacity-50'
  async function change(id,choice,next) {
    if (locked) return
    setSaving(true)
    try {
      if (scope) await post(endpoint,{id,choice})
      setHistory(next)
      setError('')
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }
  function undo() {
    const id = history.at(-1)[0]
    const next = history.slice(0,-1)
    change(id,new Map(next).get(id) || 'clear',next)
  }
  function decide(action) {
    if (current) change(current.id,action,[...history,[current.id,action]])
  }
  function keys(event) {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    const action = {ArrowLeft:'pass', ArrowDown:'later', ArrowRight:'pick'}[event.key]
    if (action) {
      event.preventDefault()
      if (action !== 'later' || mode === 'Cards') decide(action)
    }
  }
  function swipe(event) {
    if (!start.current) return
    const dx = event.clientX - start.current.x
    const dy = event.clientY - start.current.y
    start.current = null
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy)) decide(dx > 0 ? 'pick' : 'pass')
    else if (dy > 65 && mode === 'Cards') decide('later')
  }
  const render = renderCard || (item => children.props.children[items.indexOf(item)])
  const picks = items.filter(item => choices.get(item.id) === 'pick')
  const label = path.includes('/candidates') || path.includes('/applicants') ? 'Shortlist' : 'Interested'
  const tabs = ['Results','Cards','Review later',label]
  return <section>
    <div className="mb-4 flex flex-wrap gap-2">
      {tabs.map((tab,i) => <button key={tab} aria-pressed={mode === tab}
        className={button + ' aria-pressed:bg-blue-700 aria-pressed:text-white'}
        onClick={() => setMode(tab)}>{tab}{i === 2 ? ' ('+later.length+')' : i === 3 ? ' ('+picks.length+')' : ''}</button>)}
    </div>
    {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
    {mode === 'Results' ? children : <>
      <p className="mb-3 text-xs text-muted">{scope ? (saving ? 'Saving…' : 'Private choices for this page are saved to your account.') : 'Sign in to save choices.'} Open details to apply or change an application status.</p>
      {mode === label ? (picks.length ? picks.map(item => <div key={item.id} className="mb-3 grid">{render(item)}</div>) : <p>No selections yet.</p>) :
        <div ref={deck} tabIndex={0} onKeyDown={keys} aria-label="Discovery cards" className="mx-auto max-w-xl rounded-2xl bg-white p-5 shadow-card focus:outline-blue-500">
          {current ? <>
            <div className="mb-3 flex justify-between text-sm text-muted">
              <span aria-live="polite">{queue.length} remaining</span>
              {onDetails ? <button className="text-blue-700" onClick={() => onDetails(current.id)}>Review application ↗</button> :
                <Link className="text-blue-700" to={path+'/'+current.id}>View details ↗</Link>}
            </div>
            <div className="grid">{render(current)}</div>
            {current.location && current.title && <p className="mt-3 text-sm text-slate-600">{current.location}</p>}
            <div className="my-4 cursor-grab touch-none select-none rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-600"
              onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId)
                e.currentTarget.parentElement.focus()
                start.current = {x:e.clientX,y:e.clientY}
              }} onPointerCancel={() => {start.current = null}} onPointerUp={swipe}>
              Drag here or use ← Pass · ↓ Later · → Select
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <button disabled={locked} className={button} onClick={() => decide('pass')}>← Pass</button>
              {mode === 'Cards' && <button disabled={locked} className={button} onClick={() => decide('later')}>↓ Review later</button>}
              <button disabled={locked} className={button} onClick={() => decide('pick')}>{label} →</button>
            </div>
          </> : <p>Queue complete. Switch to Results or review your selections.</p>}
        </div>}
      <button className="mt-3 text-sm text-blue-700 disabled:opacity-40" disabled={locked || !history.length}
        onClick={undo}>Undo last decision</button>
    </>}
  </section>
}
