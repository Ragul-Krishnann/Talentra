import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, MessageCircle, Search, Send } from 'lucide-react'
import { get, post } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { ROLE_HOME } from '../lib/nav'
import { useDebounced, useTitle } from '../lib/hooks'
import { Avatar } from '../components/ui'

const time = value => new Date(value).toLocaleString([], {
  month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'
})

export default function Messages() {
  useTitle('Messages')
  const {user} = useAuth()
  const {peer} = useParams()
  const base = ROLE_HOME[user.role] + '/messages'
  const [input,setInput] = useState('')
  const query = useDebounced(input.trim(),250)
  const [people,setPeople] = useState([])
  const [error,setError] = useState('')
  const [version,refresh] = useState(0)
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const data = await get('/messages',{q:query})
        if (active) { setPeople(data.people); setError('') }
      } catch (e) { if (active) setError(e.message) }
    }
    load()
    const timer = query ? null : setInterval(load,4000)
    return () => { active=false; clearInterval(timer) }
  },[query,version,user.id])
  return <section className="flex h-[calc(100dvh-6rem)] min-h-96 overflow-hidden rounded-3xl border border-line bg-white">
    <aside className={'w-full shrink-0 flex-col border-line md:flex md:w-72 md:border-r '+(peer?'hidden':'flex')}>
      <div className="p-5">
        <h1 className="mb-4 text-2xl font-semibold">Messages</h1>
        <label className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-3 text-sm">
          <Search size={17}/><input autoComplete="off" type="search" aria-label="Find a member" placeholder="Search people or companies" className="min-w-0 flex-1 outline-none" value={input} onChange={e=>setInput(e.target.value)}/>
        </label>
      </div>
      <div className="overflow-y-auto">
        {error && <p role="alert" className="p-4 text-red-700">{error}</p>}
        {!error && !people.length && <p className="px-5 text-sm text-muted">{query?'No matching members.':'Search a name to start your first chat.'}</p>}
        {people.map(person=><Link key={person.id} to={base+'/'+person.id} onClick={()=>setInput('')}
          className={'flex items-center gap-3 px-4 py-4 hover:bg-slate-50 '+(String(person.id)===peer?'bg-blue-50':'')}>
          <Avatar name={person.name} size={38}/>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{person.name}</p>
            <p className="truncate text-xs text-muted">{query?person.role:person.preview||'Spotlight request accepted'}</p></div>
          {!!person.unread && <span className="rounded-full bg-blue-700 px-2 py-1 text-xs text-white">{person.unread}</span>}
        </Link>)}
      </div>
    </aside>
    {peer ? <Thread key={user.id+'-'+peer} peer={peer} base={base} refresh={refresh}/> :
      <div className="hidden flex-1 flex-col items-center justify-center gap-3 md:flex">
        <MessageCircle className="text-blue-700" size={36}/><h2 className="text-xl font-semibold">Your conversations</h2>
        <p className="max-w-sm px-5 text-center text-sm text-muted">Choose a chat or search for someone. Accepted Spotlight requests appear here too.</p>
      </div>}
  </section>
}

function Thread({peer,base,refresh}) {
  const path = '/messages/'+peer
  const [person,setPerson] = useState(null)
  const [messages,setMessages] = useState([])
  const [draft,setDraft] = useState('')
  const [more,setMore] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [revision,reload] = useState(0)
  const list = useRef(null)
  const bottom = useRef(true)
  const older = useRef(false)
  const last = messages.at(-1)?.id
  useEffect(()=>{
    let active = true
    let running = false
    async function load() {
      if (running || document.hidden) return
      running = true
      try {
        const data = await get(path)
        if (!active) return
        setPerson(data.person)
        if (!older.current) setMore(data.more)
        setMessages(prev=>{
          const merged = new Map(prev.map(m=>[m.id,m]))
          for (const m of data.messages) merged.set(m.id,m)
          return Array.from(merged.values()).sort((a,b)=>a.id-b.id)
        })
        const unseen = data.messages.filter(m=>!m.mine && !m.read_at)
        if (unseen.length && !document.hidden) {
          await post(path+'/read',{through:unseen.at(-1).id})
          if (active) refresh(x=>x+1)
        }
      } catch (e) { if (active) setError(e.message) }
      finally { running=false }
    }
    load()
    const timer=setInterval(load,2500)
    return ()=>{active=false;clearInterval(timer)}
  },[path,refresh,revision])
  useEffect(()=>{
    if (bottom.current && list.current) list.current.scrollTop=list.current.scrollHeight
  },[last])
  async function earlier() {
    setBusy(true)
    try {
      const data=await get(path,{before:messages[0].id})
      older.current=true
      const node=list.current
      const height=node.scrollHeight
      setMessages(prev=>[...data.messages,...prev])
      setMore(data.more)
      requestAnimationFrame(()=>{node.scrollTop+=node.scrollHeight-height})
    } catch(e) {setError(e.message)}
    finally {setBusy(false)}
  }
  async function send(event) {
    event.preventDefault()
    if (!draft.trim() || busy) return
    setBusy(true)
    try {
      await post(path,{body:draft.trim()})
      setDraft('');setError('');bottom.current=true
      reload(x=>x+1);refresh(x=>x+1)
    } catch(e) {setError(e.message)}
    finally {setBusy(false)}
  }
  return <div className="flex min-w-0 flex-1 flex-col">
    <header className="flex items-center gap-3 border-b border-line p-5">
      <Link to={base} aria-label="Back to inbox" className="md:hidden"><ArrowLeft/></Link>
      {person && <><Avatar name={person.name} size={38}/><div><h2 className="font-semibold">{person.name}</h2><p className="text-xs capitalize text-muted">{person.role}</p></div></>}
    </header>
    <div ref={list} role="log" className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70 p-5"
      onScroll={e=>{const n=e.currentTarget; bottom.current=n.scrollHeight-n.clientHeight-n.scrollTop<80}}>
      {more && <button disabled={busy} onClick={earlier} className="mx-auto block text-sm text-blue-700">Load earlier messages</button>}
      {person && !messages.length && <p className="mt-12 text-center text-sm text-muted">Start a conversation with {person.name}.</p>}
      {messages.map(m=><div key={m.id} className={'my-3 flex flex-col '+(m.mine?'items-end':'items-start')}>
        <p className={'max-w-[84%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm '+(m.mine?'rounded-br-sm bg-blue-700 text-white':'rounded-bl-sm border border-line bg-white')}>{m.body}</p>
        <span className="mt-1 text-[11px] text-muted">{time(m.sent_at)}{m.mine && (m.read_at?' · Seen':' · Sent')}</span>
      </div>)}
    </div>
    {error && <p role="alert" className="p-3 text-red-700">{error}</p>}
    <form onSubmit={send} className="flex items-center gap-3 border-t border-line p-4">
      <textarea rows={2} maxLength={4000} aria-label="Message" placeholder="Write a message…" disabled={!person || busy} value={draft}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit()}}}
        onChange={e=>setDraft(e.target.value)} className="min-w-0 flex-1 resize-none rounded-xl bg-slate-100 p-3 text-sm"/>
      <button aria-label="Send message" disabled={!draft.trim()||busy||!person} className="rounded-full bg-blue-700 p-3 text-white disabled:opacity-40"><Send size={19}/></button>
    </form>
  </div>
}
