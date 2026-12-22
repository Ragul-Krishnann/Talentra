import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { get, post, del } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { ROLE_HOME } from '../../lib/nav'
import { NavBar } from '../../layouts/PublicLayout'
import { localProjects, validateClip } from '../../lib/spotlight'
import { Bookmark, ChevronLeft, ChevronRight, Plus } from 'lucide-react'

const btn = 'inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-medium hover:border-blue-500 disabled:opacity-40'
const primary = btn + ' bg-blue-700 text-white hover:bg-blue-800'
const field = 'block w-full rounded-xl border border-slate-300 px-3 py-2 my-2 text-sm'
const key = 'talentra.preview.activity.v1'

function Preview({ project }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!project.file) return
    const src = URL.createObjectURL(project.file)
    ref.current.src = src
    return () => URL.revokeObjectURL(src)
  }, [project.file])
  if (project.file) return <video className="w-full aspect-video bg-black" controls playsInline ref={ref} />
  return <video className="w-full aspect-video bg-black" controls playsInline src={project.video} />
}

export default function Spotlight({ projects, embedded = false }) {
  const { user, loading } = useAuth()
  const live = !projects
  return <Gallery key={user?.id ?? 'guest'} {...{user,loading,live,projects,embedded}} />
}

function Gallery({user,loading,live,projects,embedded}) {
  const [page,setPage] = useState(0)
  const [more,setMore] = useState(false)
  const [revision,reload] = useState(0)
  const [fetching,setFetching] = useState(false)
  const [uploads,setUploads] = useState([])
  const [activity,setActivity] = useState(() => {
    if (live) return {}
    try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
  })
  const [requests,setRequests] = useState([])
  const [box,setBox] = useState('')
  const [requestError,setRequestError] = useState('')
  useEffect(() => {
    if (!live || !user) return
    let active = true
    async function refresh() {
      try {
        const data = await get('/spotlight/requests')
        if (active) { setRequests(data.requests); setRequestError('') }
      } catch (err) { if (active) setRequestError(err.message) }
    }
    refresh()
    const timer = setInterval(refresh,15000)
    return () => { active=false; clearInterval(timer) }
  },[live,user,revision,box])
  async function answer(id,status) {
    setBusy(true)
    try {
      await post('/spotlight/requests/'+id,{status})
      setRequests(rows=>rows.map(row=>row.id===id?{...row,status}:row))
      reload(x=>x+1)
    } catch (err) { setRequestError(err.message) }
    finally { setBusy(false) }
  }
  const pending = requests.filter(r=>!r.sent && r.status==='pending').length
  const messages = requests.filter(r=>r.sent===(box==='Sent'))
  const [tab,setTab] = useState('Explore')
  const [query,setQuery] = useState('')
  const [index,setIndex] = useState(0)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const dialog = useRef(null)
  const [intent,setIntent] = useState('')
  useEffect(() => {
    if (live) return
    localProjects().then(rows => setUploads(rows.reverse())).catch(() => setError('Local video storage unavailable.'))
  }, [live])
  useEffect(() => {
    if (!live || !user) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setFetching(true)
      try {
        const data = await get('/spotlight',{page,q:query,tab})
        if (controller.signal.aborted) return
        const flags = {}
        for (const row of data.projects) {
          flags['save'+row.id] = row.saved
          flags['person'+row.owner_id] = row.following
          for (const [kind,message] of Object.entries(row.drafts || {})) flags[kind+row.id]=message
        }
        setActivity(flags)
        setMore(data.more)
        setUploads(data.projects.map(row=>({...row,video:'/api/spotlight/'+row.id+'/video'})))
        setError('')
      } catch (err) {
        if (!controller.signal.aborted) { setUploads([]); setError(err.message); setMore(false) }
      } finally { if (!controller.signal.aborted) setFetching(false) }
    },150)
    return () => { clearTimeout(timer); controller.abort() }
  },[live,user,page,query,tab,revision])
  async function remember(id,value) {
    if (live) {
      const action = id.startsWith('person') ? 'follow' : id.startsWith('save') ? 'save' : intent
      try {
        await post('/spotlight/'+p.id+'/activity',{action,value})
        reload(x=>x+1)
        return true
      } catch (err) { setError(err.message); return false }
    }
    const next = {...activity,[id]:value}
    try { localStorage.setItem(key,JSON.stringify(next)); setActivity(next); return true }
    catch { setError('Browser storage unavailable.'); return false }
  }
  const results = live ? uploads : [...uploads,...projects].filter(p =>
    [p.name,p.company,p.title,p.skills].join(' ').toLowerCase().includes(query.trim().toLowerCase()) &&
    (tab === 'Explore' || (tab === 'Saved' && activity['save'+p.id]) ||
    (tab === 'Following' && (activity['person'+p.name] || activity['company'+p.company])) ||
    (tab === 'My projects' && p.file)))
  const position = Math.min(index,results.length-1)
  const p = results[position]
  function show(action) { setIntent(action); setError(''); dialog.current.showModal() }
  async function submit(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setBusy(true)
    try {
      const {file,title,skills,description,url,message} = Object.fromEntries(data)
      if (intent === 'Add project') {
        if (!title.trim() || !skills.trim()) throw Error('Add a title and skills.')
        if (url && !/^https?:\/\//i.test(url)) throw Error('Use an HTTP or HTTPS portfolio link.')
        await validateClip(file)
        if (live) {
          await api.post('/spotlight',data,{headers:{'Content-Type':'multipart/form-data','X-Talentra-Upload':'1'},timeout:120000})
          setPage(0); setIndex(0); setQuery(''); setTab('My projects'); reload(x=>x+1)
        } else {
          const item = { id:crypto.randomUUID(), name:'You', file, title,skills,description,url,hire:data.has('hire'),collab:data.has('collab') }
          await localProjects('put',item)
          setUploads(old => [item,...old]); setIndex(0); setQuery(''); setTab('My projects')
        }
      } else if (intent === 'Remove project') {
        if (live) { await del('/spotlight/'+p.id); reload(x=>x+1) }
        else await localProjects('delete',p.id)
        setUploads(old => old.filter(x => x.id !== p.id))
      } else if (live && e.nativeEvent.submitter?.value !== 'draft') {
        if (!message.trim()) throw Error('Write a message first.')
        await post('/spotlight/'+p.id+'/requests',{kind:intent,message})
        setBox('Sent')
        reload(x=>x+1)
      } else if (!message.trim() || !(await remember(intent+p.id,message))) throw Error('Could not save draft. Check your message and storage.')
      dialog.current.close(); setIntent('')
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <>
    {!embedded && <div className="bg-ink"><NavBar /></div>}
    <section className={'mx-auto w-full max-w-6xl text-slate-900 ' + (embedded ? 'py-2' : 'px-6 py-10')}>
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <h1 className="text-4xl font-semibold tracking-tight">Spotlight</h1>
        {(!live || ['candidate','employer'].includes(user?.role)) && <button className={primary} onClick={()=>{setBox('');show('Add project')}}><Plus size={18}/> Add project</button>}
      </div>
      <p className="mt-3 text-sm text-slate-500">{live ? 'Discover projects from Talentra members. Published videos are visible to all signed-in accounts.' : 'Local preview · Changes stay in this browser.'}</p>
      {live && user && <div className="my-5 flex gap-2 flex-wrap">
        {['Projects','Inbox','Sent'].map(name=><button key={name} className={btn+' aria-pressed:bg-blue-700 aria-pressed:text-white'} aria-pressed={(box||'Projects')===name} onClick={()=>setBox(name==='Projects'?'':name)}>
          {name}{name==='Inbox' && pending>0 ? ' ('+pending+')' : ''}
        </button>)}
      </div>}
      {requestError && <p role="alert">{requestError}</p>}
      {box ? <div className="space-y-3">
        {!messages.length && <p className="py-10 text-center text-slate-500">No requests here yet.</p>}
        {messages.map(r=><article key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="font-semibold">{r.kind==='Hire'?'Hiring':'Collaboration'} · {r.title}</h2>
            <span className="text-sm font-medium capitalize text-blue-700">{r.status}</span>
          </div>
          <p className="my-2 text-sm text-slate-500">{r.sent?'To':'From'} {r.name} ({r.role}) · {new Date(r.created_at).toLocaleString()}</p>
          <p className="whitespace-pre-wrap break-words">{r.message}</p>
          {r.status==='accepted' && <Link className={primary+' mt-4'} to={ROLE_HOME[user.role]+'/messages/'+r.peer_id}>Open chat →</Link>}
          {!r.sent && r.status==='pending' && <div className="mt-4 flex gap-3">
            <button className={primary} disabled={busy} onClick={()=>answer(r.id,'accepted')}>Accept</button>
            <button className={btn} disabled={busy} onClick={()=>answer(r.id,'rejected')}>Reject</button>
          </div>}
        </article>)}
      </div> : <>
      <div className="my-7 flex gap-2 flex-wrap items-center">
        {['Explore','Following','Saved','My projects'].map(t=><button key={t} className={btn+' aria-pressed:bg-blue-50 aria-pressed:text-blue-700'} aria-pressed={tab===t} onClick={()=>{setTab(t);setPage(0);setIndex(0)}}>{t}</button>)}
        <input type="search" aria-label="Search Spotlight" className={field+' md:ml-auto md:max-w-xs'} placeholder="Search projects, creators or skills" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);setIndex(0)}}/>
      </div>
      {error && !intent && <p role="alert">{error}</p>}
      {live && !user ? <Link to="/login" className={primary}>{loading?'Checking account…':'Sign in to view projects'}</Link> : fetching && !p ? <p>Loading projects…</p> : p ? <>
        <article className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[1.65fr_1fr]">
          <div className="grid items-center bg-[#101d43]"><Preview key={p.id} project={p}/></div>
          <div className="p-7 space-y-5">
            <h2 className="text-2xl font-semibold">{p.title}</h2>
            {p.file || p.mine ? <p>Your project</p> : (live ? [['person',p.name]] : [['person',p.name],['company',p.company]]).map(([kind,name])=>
              <div key={kind} className="flex justify-between text-sm"><span>{name}</span><button className="text-blue-700" onClick={()=>remember(kind+(p.owner_id??name),!activity[kind+(p.owner_id??name)])}>{activity[kind+(p.owner_id??name)]?'Unfollow':'+ Follow'}</button></div>)}
            <p className="text-sm text-slate-600">{p.description}</p>
            <div className="flex flex-wrap gap-2">{p.skills.split(',').map((skill,i)=><span key={i} className="bg-slate-100 rounded-lg px-3 py-1 text-xs">{skill.trim()}</span>)}</div>
            {p.url && <a className="block text-blue-700" target="_blank" rel="noreferrer" href={p.url}>View portfolio ↗</a>}
            <div className="flex gap-2 flex-wrap">
              {['Hire','Collaborate'].filter((_,i)=>i?p.collab:p.hire).map(action=>p.file || p.mine ?
                <span key={action}>{action==='Hire'?'Available for hire':'Open to collaboration'}</span> :
                <button key={action} className={action==='Hire'?primary:btn} onClick={()=>requests.some(r=>r.sent && r.project_id===p.id && r.kind===action)?setBox('Sent'):show(action)}>{action}{requests.some(r=>r.sent && r.project_id===p.id && r.kind===action)?' · sent':activity[action+p.id]?' · draft':''}</button>)}
              {!p.hire && !p.collab && <span>Showcase only</span>}
              <button className={btn} onClick={()=>remember('save'+p.id,!activity['save'+p.id])}><Bookmark size={16}/>{activity['save'+p.id]?'Saved':'Save'}</button>
              {(p.file || p.mine) && <button className={btn} onClick={()=>show('Remove project')}>Remove</button>}
            </div>
          </div>
        </article>
        <div className="mt-6 flex items-center justify-center gap-5 text-sm">
          <button className={btn} disabled={!position} onClick={()=>setIndex(position-1)}><ChevronLeft size={16}/> Previous</button>
          {position+1} / {results.length}
          <button className={btn} disabled={position===results.length-1} onClick={()=>setIndex(position+1)}>Next <ChevronRight size={16}/></button>
        </div>
      </> : <p className="py-16 text-center">No projects here yet. Check your filters or come back after a creator publishes.</p>}
      {live && user && (page>0 || more) && <div className="flex justify-center gap-4 mt-4">
        <button className={btn} disabled={!page} onClick={()=>{setPage(page-1);setIndex(0)}}>Previous page</button>
        <button className={btn} disabled={!more} onClick={()=>{setPage(page+1);setIndex(0)}}>More projects</button>
      </div>}
      </>}
      <dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault();else setIntent('')}} className="m-auto w-full max-w-lg rounded-2xl p-7 backdrop:bg-slate-950/50">
        {intent && (p || intent==='Add project') && <form onSubmit={submit} className="space-y-4 text-sm">
          <h2 className="text-xl font-semibold">{intent}</h2>
          {intent==='Add project' ? <>
            <label className="block">Project title<input className={field} name="title" required maxLength={90}/></label>
            <label className="block">MP4 or WebM · 3 minutes, 50 MB max<input className={field} type="file" name="file" required accept="video/mp4,video/webm"/></label>
            <input className={field} placeholder="Skills, separated by commas" aria-label="Skills" name="skills" required maxLength={180}/>
            <textarea className={field} name="description" aria-label="Project description" placeholder="What did you build?" maxLength={700}/>
            <input className={field} name="url" type="url" aria-label="Portfolio URL" placeholder="Portfolio URL (optional)"/>
            <label><input type="checkbox" name="hire"/> Available for hire</label>
            <label className="ml-4"><input type="checkbox" name="collab"/> Open to collaboration</label>
            <p>Leave both unchecked for showcase only.</p>
          </> : intent==='Remove project' ? <p>Delete this project, its video and associated requests permanently?</p> : <>
            <p>{live ? 'Request to' : 'Draft for'} {p.name} about {p.title}. {live ? 'Send to their Spotlight inbox or save privately.' : 'Local preview only.'}</p>
            <textarea name="message" className={field} aria-label="Message" required maxLength={1500} defaultValue={activity[intent+p.id] || ''}/>
          </>}
          {error && <p className="text-red-700" role="alert">{error}</p>}
            {live && ['Hire','Collaborate'].includes(intent) && <button className={primary} type="submit" value="send" disabled={busy}>Send request</button>}
          <button className={btn} value="draft" disabled={busy}>{intent==='Add project'?(live?'Publish':'Save locally'):intent==='Remove project'?'Delete':'Save draft'}</button>
          <button type="button" className={btn} disabled={busy} onClick={()=>{dialog.current.close();setIntent('');setError('')}}>Cancel</button>
        </form>}
      </dialog>
    </section>
  </>
}
