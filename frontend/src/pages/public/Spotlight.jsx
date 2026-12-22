import { useEffect, useRef, useState } from 'react'
import { NavBar } from '../../layouts/PublicLayout'
import { localProjects, validateClip } from '../../lib/spotlight'
import { Bookmark, ChevronLeft, ChevronRight, Plus } from 'lucide-react'

const samples = [
  { id:'wave', name:'Ananya Rao', company:'Orbit Studio', title:'Waveform study', skills:'SVG, Creative coding', description:'A layered line study for a music player. Each curve follows a different phase of the same wave.', hire:true, collab:true },
  { id:'orbit', name:'Dev Patel', company:'Form Lab', title:'Orbital identity', skills:'Geometry, Branding', description:'A modular identity built from a single ellipse repeated around a common axis.', collab:true },
]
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
  return <svg viewBox="0 0 640 400" className="w-full" role="img" aria-label={project.title}>
    <rect width="640" height="400" fill="#101d43"/>
    <g fill="none" strokeWidth="1.6">{Array.from({length:42},(_,i) =>
      project.id === 'wave' ?
        <path key={i} stroke={'hsl('+(167+i*2)+' 90% 73%)'} d={'M-10 '+(85+i*5)+' C155 '+(510-i*12)+' 445 '+(-265+i*20)+' 650 '+(180+i*3)} /> :
        <ellipse key={i} cx="320" cy="200" rx="165" ry="74" stroke={'hsl('+(12+i)+' 100% 70%)'} transform={'rotate('+(i*4.28)+' 320 200)'}/>)}</g>
    <text x="24" y="375" fill="white" fontSize="12" letterSpacing="3">SAMPLE PROJECT</text>
  </svg>
}

export default function Spotlight() {
  const [uploads,setUploads] = useState([])
  const [activity,setActivity] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
  })
  const [tab,setTab] = useState('Explore')
  const [query,setQuery] = useState('')
  const [index,setIndex] = useState(0)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const dialog = useRef(null)
  const [intent,setIntent] = useState('')
  useEffect(() => {
    localProjects().then(rows => setUploads(rows.reverse())).catch(() => setError('Local video storage unavailable.'))
  }, [])
  function remember(id,value) {
    const next = {...activity,[id]:value}
    try { localStorage.setItem(key,JSON.stringify(next)); setActivity(next); return true }
    catch { setError('Browser storage unavailable.'); return false }
  }
  const results = [...uploads,...samples].filter(p =>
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
        const item = { id:Date.now(), name:'You', file, title,skills,description,url,hire:data.has('hire'),collab:data.has('collab') }
        await localProjects('put',item)
        setUploads(old => [item,...old]); setIndex(0); setQuery(''); setTab('My projects')
      } else if (intent === 'Remove project') {
        await localProjects('delete',p.id)
        setUploads(old => old.filter(x => x.id !== p.id))
      } else if (!message.trim() || !remember(intent+p.id,message)) throw Error('Could not save draft. Check your message and storage.')
      dialog.current.close(); setIntent('')
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <>
    <div className="bg-ink"><NavBar /></div>
    <main className="mx-auto w-full max-w-6xl px-6 py-10 text-slate-900">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <h1 className="text-4xl font-semibold tracking-tight">Spotlight</h1>
        <button className={primary} onClick={()=>show('Add project')}><Plus size={18}/> Add project</button>
      </div>
      <p className="mt-3 text-sm text-slate-500">Local preview · Sample creators are fictional. Videos, follows and drafts stay in this browser, visible to anyone using this browser profile.</p>
      <div className="my-7 flex gap-2 flex-wrap items-center">
        {['Explore','Following','Saved','My projects'].map(t=><button key={t} className={btn+' aria-pressed:bg-blue-50 aria-pressed:text-blue-700'} aria-pressed={tab===t} onClick={()=>{setTab(t);setIndex(0)}}>{t}</button>)}
        <input type="search" aria-label="Search Spotlight" className={field+' md:ml-auto md:max-w-xs'} placeholder="Search projects, creators or skills" value={query} onChange={e=>{setQuery(e.target.value);setIndex(0)}}/>
      </div>
      {error && !intent && <p role="alert">{error}</p>}
      {p ? <>
        <article className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[1.65fr_1fr]">
          <div className="grid items-center bg-[#101d43]"><Preview key={p.id} project={p}/></div>
          <div className="p-7 space-y-5">
            <h2 className="text-2xl font-semibold">{p.title}</h2>
            {p.file ? <p>Your local project</p> : [['person',p.name],['company',p.company]].map(([kind,name])=>
              <div key={kind} className="flex justify-between text-sm"><span>{name}</span><button className="text-blue-700" onClick={()=>remember(kind+name,!activity[kind+name])}>{activity[kind+name]?'Unfollow':'+ Follow'}</button></div>)}
            <p className="text-sm text-slate-600">{p.description}</p>
            <div className="flex flex-wrap gap-2">{p.skills.split(',').map((skill,i)=><span key={i} className="bg-slate-100 rounded-lg px-3 py-1 text-xs">{skill.trim()}</span>)}</div>
            {p.url && <a className="block text-blue-700" target="_blank" rel="noreferrer" href={p.url}>View portfolio ↗</a>}
            <div className="flex gap-2 flex-wrap">
              {['Hire','Collaborate'].filter((_,i)=>i?p.collab:p.hire).map(action=>p.file ?
                <span key={action}>{action==='Hire'?'Available for hire':'Open to collaboration'}</span> :
                <button key={action} className={action==='Hire'?primary:btn} onClick={()=>show(action)}>{action}{activity[action+p.id]?' · draft':''}</button>)}
              {!p.hire && !p.collab && <span>Showcase only</span>}
              <button className={btn} onClick={()=>remember('save'+p.id,!activity['save'+p.id])}><Bookmark size={16}/>{activity['save'+p.id]?'Saved':'Save'}</button>
              {p.file && <button className={btn} onClick={()=>show('Remove project')}>Remove</button>}
            </div>
          </div>
        </article>
        <div className="mt-6 flex items-center justify-center gap-5 text-sm">
          <button className={btn} disabled={!position} onClick={()=>setIndex(position-1)}><ChevronLeft size={16}/> Previous</button>
          {position+1} / {results.length}
          <button className={btn} disabled={position===results.length-1} onClick={()=>setIndex(position+1)}>Next <ChevronRight size={16}/></button>
        </div>
      </> : <p className="py-16 text-center">No projects here yet. Try Explore or change your search.</p>}
      <dialog ref={dialog} onCancel={e=>{if(busy)e.preventDefault();else setIntent('')}} className="m-auto w-full max-w-lg rounded-2xl p-7 backdrop:bg-slate-950/50">
        {intent && <form onSubmit={submit} className="space-y-4 text-sm">
          <h2 className="text-xl font-semibold">{intent}</h2>
          {intent==='Add project' ? <>
            <label className="block">Project title<input className={field} name="title" required maxLength={90}/></label>
            <label className="block">Video · 3 minutes, 50 MB max<input className={field} type="file" name="file" required accept="video/*"/></label>
            <input className={field} placeholder="Skills, separated by commas" aria-label="Skills" name="skills" required maxLength={180}/>
            <textarea className={field} name="description" aria-label="Project description" placeholder="What did you build?" maxLength={700}/>
            <input className={field} name="url" type="url" aria-label="Portfolio URL" placeholder="Portfolio URL (optional)"/>
            <label><input type="checkbox" name="hire"/> Available for hire</label>
            <label className="ml-4"><input type="checkbox" name="collab"/> Open to collaboration</label>
            <p>Leave both unchecked for showcase only.</p>
          </> : intent==='Remove project' ? <p>Delete this local video and project permanently?</p> : <>
            <p>Draft for {p.name} about {p.title}. No message will be sent.</p>
            <textarea name="message" className={field} aria-label="Message" required maxLength={1500} defaultValue={activity[intent+p.id] || ''}/>
          </>}
          {error && <p className="text-red-700" role="alert">{error}</p>}
          <button className={primary} disabled={busy}>{intent==='Add project'?'Save locally':intent==='Remove project'?'Delete':'Save draft'}</button>
          <button type="button" className={btn} disabled={busy} onClick={()=>{dialog.current.close();setIntent('');setError('')}}>Cancel</button>
        </form>}
      </dialog>
    </main>
  </>
}
