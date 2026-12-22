import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Link, useLocation } from 'react-router-dom'

// Only hold IDs from the current search page. Never cache private profiles.
export default function Discovery({ items, path, children, busy }) {
  const { user } = useAuth()
  const location = useLocation()
  const scope = user ? JSON.stringify([user.id, path, location.key]) : null
  return <Queue key={scope} scope={scope} {...{items,path,children,busy}} />
}

function Queue({items,path,children,busy,scope}) {
  const [saved] = useState(() => {
    if (!scope) return null
    try { return JSON.parse(sessionStorage.getItem(scope)) } catch { return null }
  })
  const [mode, setMode] = useState(saved?.mode || 'Results')
  const [history, setHistory] = useState(Array.isArray(saved?.history) ? saved.history : [])
  const deck = useRef(null)
  useEffect(() => {
    if (scope) {
      try { sessionStorage.setItem(scope,JSON.stringify({mode,history})) } catch { /* storage disabled */ }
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
  function decide(action) {
    if (!busy && current) setHistory([...history, [current.id, action]])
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
  const render = item => children.props.children[items.indexOf(item)]
  const picks = items.filter(item => choices.get(item.id) === 'pick')
  const label = path.includes('recruiter') ? 'Shortlist' : 'Interested'
  const tabs = ['Results','Cards','Review later',label]
  return <section>
    <div className="mb-4 flex flex-wrap gap-2">
      {tabs.map((tab,i) => <button key={tab} aria-pressed={mode === tab}
        className={button + ' aria-pressed:bg-blue-700 aria-pressed:text-white'}
        onClick={() => setMode(tab)}>{tab}{i === 2 ? ' ('+later.length+')' : i === 3 ? ' ('+picks.length+')' : ''}</button>)}
    </div>
    {mode === 'Results' ? children : <>
      <p className="mb-3 text-xs text-muted">Personal review queue for these results. Open details to apply or contact.</p>
      {mode === label ? (picks.length ? picks.map(item => <div key={item.id} className="mb-3 grid">{render(item)}</div>) : <p>No selections yet.</p>) :
        <div ref={deck} tabIndex={0} onKeyDown={keys} aria-label="Discovery cards" className="mx-auto max-w-xl rounded-2xl bg-white p-5 shadow-card focus:outline-blue-500">
          {current ? <>
            <div className="mb-3 flex justify-between text-sm text-muted">
              <span aria-live="polite">{queue.length} remaining</span>
              <Link className="text-blue-700" to={path+'/'+current.id}>View details ↗</Link>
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
              <button disabled={busy} className={button} onClick={() => decide('pass')}>← Pass</button>
              {mode === 'Cards' && <button disabled={busy} className={button} onClick={() => decide('later')}>↓ Review later</button>}
              <button disabled={busy} className={button} onClick={() => decide('pick')}>{label} →</button>
            </div>
          </> : <p>Queue complete. Switch to Results or review your selections.</p>}
        </div>}
      <button className="mt-3 text-sm text-blue-700 disabled:opacity-40" disabled={!history.length}
        onClick={() => setHistory(history.slice(0,-1))}>Undo last decision</button>
    </>}
  </section>
}
