import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { Activity, ArrowUpRight, BarChart3, Check, ChevronRight, CircleHelp, Clapperboard, Crown, Flame, LogIn, Menu, MessageCircle, Radio, Shield, Sparkles, Trophy, Users, Vote, X } from 'lucide-react'
import { supabase, isSupabaseConfigured, type Contestant } from './lib/supabase'
import { demoContestants } from './lib/data'

const brand = import.meta.env.VITE_BRAND_NAME || 'Truth Slayer Live'
const showName = import.meta.env.VITE_SHOW_NAME || 'Bigg Boss Fan Arena'

function Header() {
 const [open,setOpen] = useState(false)
 const [user,setUser] = useState<string|null>(null)
 useEffect(() => {
   if (!supabase) return
   supabase.auth.getUser().then(({data}) => setUser(data.user?.email ?? null))
   const {data:{subscription}} = supabase.auth.onAuthStateChange((_e,s) => setUser(s?.user.email ?? null))
   return () => subscription.unsubscribe()
 },[])
 const links = [['Arena','/'],['Fan Voting','/voting'],['Episodes','/episodes'],['Community','/community']]
 return <header className="site-header"><div className="container nav-wrap">
  <Link to="/" className="brand"><span className="brand-mark"><Radio size={19}/></span><span>{brand}<small>THE FAN ARENA</small></span></Link>
  <nav className={open?'nav-links show':'nav-links'}>{links.map(([n,p])=><NavLink key={p} to={p} onClick={()=>setOpen(false)}>{n}</NavLink>)}</nav>
  <div className="nav-actions">{user ? <Link className="user-chip" to="/profile">{user.split('@')[0]}</Link> : <Link className="btn btn-small btn-outline" to="/login"><LogIn size={15}/> Sign in</Link>}<button className="mobile-menu" onClick={()=>setOpen(!open)} aria-label="Toggle menu">{open?<X/>:<Menu/>}</button></div>
 </div></header>
}
function ContestantCard({c,index,onVote,voted}:{c:Contestant,index:number,onVote:(id:string)=>void,voted:string|null}) {
 const total = c.vote_count || 0
 return <article className="contestant-card">
  <div className="rank-badge">#{index+1}</div>
  <div className="avatar">{c.image_url?<img src={c.image_url} alt={c.name}/>:<span>{c.name.slice(0,1).toUpperCase()}</span>}</div>
  <div className="contestant-info"><h3>{c.name}</h3><p>{c.tagline || 'Contestant'}</p><div className="vote-meter"><span style={{width:`${Math.min(100,(total/15000)*100)}%`}}/></div><small>{total.toLocaleString('en-IN')} fan points</small></div>
  <button className={`vote-btn ${voted===c.id?'voted':''}`} onClick={()=>onVote(c.id)} disabled={!!voted}>{voted===c.id?<><Check size={15}/> Voted</>:<><Vote size={15}/> Vote</>}</button>
 </article>
}
function Arena() {
 const [contestants,setContestants] = useState<Contestant[]>(demoContestants)
 const [voted,setVoted] = useState<string|null>(null)
 const [videoId,setVideoId] = useState('')
 const [liveTitle,setLiveTitle] = useState('Live Fan Discussion')
 const [chat,setChat] = useState<{id:string;body:string;name:string;time:string}[]>([])
 const [message,setMessage] = useState('')
 const [notice,setNotice] = useState('Demo mode: connect Supabase and run the SQL migration to enable live voting and chat.')
 useEffect(()=>{
  if(!supabase) return
  let active = true
  async function load(){
   const {data:stream} = await supabase!.from('streams').select('*').eq('is_live',true).order('created_at',{ascending:false}).limit(1).maybeSingle()
   if(stream && active){setVideoId(stream.youtube_video_id || '');setLiveTitle(stream.title)}
   const {data:cs} = await supabase!.rpc('get_fan_rankings')
   if(cs && active) setContestants(cs as Contestant[])
   const {data:msgs} = await supabase!.from('chat_messages').select('id,body,created_at,profiles(display_name)').eq('is_hidden',false).order('created_at',{ascending:false}).limit(30)
   if(msgs && active) setChat(msgs.reverse().map((m:any)=>({id:m.id,body:m.body,name:m.profiles?.display_name||'Fan',time:new Date(m.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})})))
  }
  load()
  const channel=supabase.channel('arena-live').on('postgres_changes',{event:'*',schema:'public',table:'chat_messages'},()=>load()).on('postgres_changes',{event:'*',schema:'public',table:'contestants'},()=>load()).on('postgres_changes',{event:'*',schema:'public',table:'votes'},()=>load()).on('postgres_changes',{event:'*',schema:'public',table:'streams'},()=>load()).subscribe()
  return ()=>{active=false;supabase?.removeChannel(channel)}
 },[])
 async function vote(id:string){
  if(!supabase){setVoted(id);setNotice('Demo vote recorded in this browser only. Connect Supabase to enable secure shared voting.');return}
  const {data:{user}}=await supabase.auth.getUser()
  if(!user){setNotice('Please sign in before voting.');return}
  const {error}=await supabase.rpc('cast_fan_vote',{p_contestant_id:id})
  if(error){setNotice(error.message);return}
  setVoted(id);setNotice('Your fan vote has been recorded. Thanks for participating!')
 }
 async function sendChat(e:React.FormEvent){
  e.preventDefault(); if(!message.trim())return
  if(!supabase){setChat(v=>[...v,{id:crypto.randomUUID(),body:message.trim(),name:'Guest Fan',time:'now'}]);setMessage('');return}
  const {data:{user}}=await supabase.auth.getUser()
  if(!user){setNotice('Sign in to join the community chat.');return}
  const {error}=await supabase.from('chat_messages').insert({user_id:user.id,body:message.trim()})
  if(error)setNotice(error.message);else setMessage('')
 }
 const sorted=useMemo(()=>[...contestants].sort((a,b)=>(b.vote_count||0)-(a.vote_count||0)),[contestants])
 return <main>
  <section className="hero container">
   <div className="hero-copy"><div className="eyebrow"><span className="pulse"/> INDEPENDENT FAN COMMUNITY</div><h1>The game is on.<br/><em>Your voice matters.</em></h1><p>Watch the conversation, back your favourite contestants and see where the fan energy is moving.</p><div className="hero-actions"><a href="#live" className="btn btn-primary"><Radio size={17}/> Enter Live Arena</a><Link to="/voting" className="btn btn-outline">Explore fan voting <ArrowUpRight size={16}/></Link></div><div className="hero-note"><Shield size={14}/> Independent fan polls — not official show voting.</div></div>
   <div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-emblem"><Crown size={55}/><span>FAN<br/>POWER</span></div><div className="float-tag tag-top"><Flame size={15}/> FAN ENERGY</div><div className="float-tag tag-bottom"><Activity size={15}/> LIVE MOMENTUM</div></div>
  </section>
  <section className="container stats-row"><div><Users/><strong>Community powered</strong><small>Fans shape the conversation</small></div><div><Vote/><strong>Open fan polls</strong><small>Transparent participation</small></div><div><Activity/><strong>Live rankings</strong><small>Updated from fan votes</small></div></section>
  <section className="container arena-grid" id="live">
   <div className="main-column">
    <div className="section-heading"><div><div className="eyebrow">THE MAIN EVENT</div><h2><span className="live-dot"/> {liveTitle}</h2></div><span className="live-pill">FAN ARENA</span></div>
    <div className="video-shell">{videoId?<iframe src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0`} title="YouTube live stream" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>:<div className="video-placeholder"><div className="play-orb"><Radio size={30}/></div><h3>Your live broadcast appears here</h3><p>Add a YouTube video ID from the admin dashboard after configuring Supabase.</p><span className="placeholder-label">STREAM PLAYER</span></div>}</div>
    <div className="notice"><CircleHelp size={16}/>{notice}</div>
    <div className="section-heading section-gap"><div><div className="eyebrow">FAN POWER INDEX</div><h2>Popularity leaderboard</h2></div><Link to="/voting" className="text-link">Full rankings <ChevronRight size={16}/></Link></div>
    <div className="contestant-list">{sorted.slice(0,5).map((c,i)=><ContestantCard key={c.id} c={c} index={i} onVote={vote} voted={voted}/>)}</div>
   </div>
   <aside className="side-column">
    <div className="panel chat-panel"><div className="panel-heading"><div><MessageCircle size={18}/><h3>Community chat</h3></div><span className="online-label"><i/> LIVE</span></div><p className="muted small">Keep it fun. Respect other fans.</p><div className="chat-messages">{chat.length?chat.map(m=><div className="chat-message" key={m.id}><div className="chat-avatar">{m.name.slice(0,1).toUpperCase()}</div><div><strong>{m.name}</strong><p>{m.body}</p><small>{m.time}</small></div></div>):<div className="empty-chat">Be the first to start the conversation.</div>}</div><form className="chat-form" onSubmit={sendChat}><input value={message} onChange={e=>setMessage(e.target.value)} placeholder="Write a message…" maxLength={500}/><button className="icon-btn" aria-label="Send message"><ArrowUpRight size={18}/></button></form><small className="muted">Sign in required for shared chat.</small></div>
    <div className="panel nomination-panel"><div className="eyebrow">THIS WEEK</div><h3>Nomination tracker</h3><p className="muted">Follow the fan conversation around the nominated contestants.</p><div className="zone-row"><span className="zone-safe">SAFE ZONE</span><span className="zone-danger">DANGER ZONE</span></div><p className="tiny muted">Zone labels are illustrative until an admin publishes a voting round.</p><Link to="/voting" className="text-link">View fan poll <ChevronRight size={15}/></Link></div>
    <div className="panel promo-panel"><Sparkles/><h3>Every fan has a voice.</h3><p>Join the community and make your support count in our independent fan polls.</p><Link to="/register" className="btn btn-primary btn-full">Join the arena</Link></div>
   </aside>
  </section>
 </main>
}
function Voting(){
 const [items,setItems]=useState<Contestant[]>(demoContestants)
 useEffect(()=>{supabase?.rpc('get_fan_rankings').then(({data})=>{if(data)setItems(data as Contestant[])})},[])
 const total=items.reduce((s,c)=>s+(c.vote_count||0),0)
 return <main className="container page-wrap"><div className="page-intro"><div className="eyebrow">INDEPENDENT FAN POLL</div><h1>Fan voting <em>& rankings</em></h1><p>Support your favourite contestant. Results represent participation on this website only and are not official television voting results.</p></div><div className="poll-summary"><div><small>TOTAL FAN POINTS</small><strong>{total.toLocaleString('en-IN')}</strong></div><div><small>CONTESTANTS</small><strong>{items.length}</strong></div><div><small>STATUS</small><strong className="open-status">● DEMO / LIVE</strong></div></div><div className="ranking-table">{items.sort((a,b)=>(b.vote_count||0)-(a.vote_count||0)).map((c,i)=><div className="ranking-row" key={c.id}><span className="rank-number">{String(i+1).padStart(2,'0')}</span><div className="avatar small-avatar">{c.image_url?<img src={c.image_url} alt={c.name}/>:c.name[0]}</div><div className="ranking-name"><strong>{c.name}</strong><div className="vote-meter"><span style={{width:`${Math.max(4,(c.vote_count||0)/(Math.max(...items.map(x=>x.vote_count||0),1))*100)}%`}}/></div></div><strong>{(c.vote_count||0).toLocaleString('en-IN')}</strong><span className="muted">PTS</span></div>)}</div></main>
}
function Episodes(){return <main className="container page-wrap"><div className="page-intro"><div className="eyebrow">WATCH & CATCH UP</div><h1>Episode <em>hub</em></h1><p>Publish episode guides, discussion links and authorized video embeds from the admin panel.</p></div><div className="empty-state"><Clapperboard size={35}/><h2>No episodes published yet</h2><p>Once Supabase is configured, add episode records through the admin dashboard.</p></div></main>}
function Community(){return <main className="container page-wrap"><div className="page-intro"><div className="eyebrow">FANS, TOGETHER</div><h1>The <em>community</em></h1><p>A place for respectful fan discussion, predictions and contestant appreciation.</p></div><div className="community-cards"><div className="panel"><MessageCircle/><h3>Live discussion</h3><p>Join the chat in the Live Arena. Sign in to send shared messages.</p><Link to="/" className="text-link">Go to arena <ChevronRight size={15}/></Link></div><div className="panel"><Trophy/><h3>Fan rankings</h3><p>See the independent popularity leaderboard and support your favourite.</p><Link to="/voting" className="text-link">View rankings <ChevronRight size={15}/></Link></div></div></main>}
function Auth({register=false}:{register?:boolean}){
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [name,setName]=useState('');const [status,setStatus]=useState('')
 async function submit(e:React.FormEvent){e.preventDefault();if(!supabase){setStatus('Configure Supabase environment variables first.');return}
  if(register){const {error}=await supabase.auth.signUp({email,password,options:{data:{display_name:name}}});setStatus(error?.message||'Check your email to confirm your account.')}
  else{const {error}=await supabase.auth.signInWithPassword({email,password});setStatus(error?.message||'Signed in successfully.')}
 }
 return <main className="auth-wrap"><form className="panel auth-card" onSubmit={submit}><div className="brand-mark large"><Radio/></div><div className="eyebrow">{register?'JOIN THE COMMUNITY':'WELCOME BACK'}</div><h1>{register?'Create your account':'Sign in'}</h1>{register&&<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Display name" maxLength={40}/>}<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email address"/><input type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password (8+ characters)"/><button className="btn btn-primary btn-full">{register?'Create account':'Sign in'}</button>{status&&<p className="notice">{status}</p>}<p className="muted small">{register?'Already registered?':'New here?'} <Link className="text-link inline" to={register?'/login':'/register'}>{register?'Sign in':'Create an account'}</Link></p></form></main>
}
function Profile(){const [email,setEmail]=useState('');useEffect(()=>{supabase?.auth.getUser().then(({data})=>setEmail(data.user?.email||''))},[]);return <main className="container page-wrap"><div className="page-intro"><div className="eyebrow">YOUR ACCOUNT</div><h1>Fan <em>profile</em></h1></div><div className="panel profile-panel"><Users/><h3>{email||'Guest profile'}</h3><p className="muted">Voting history and fan badges will appear here as the community grows.</p><button className="btn btn-outline" onClick={()=>supabase?.auth.signOut()}>Sign out</button></div></main>}
function Admin(){const [allowed,setAllowed]=useState(false);const [loading,setLoading]=useState(true);const [title,setTitle]=useState('Live Fan Discussion');const [video,setVideo]=useState('');const [status,setStatus]=useState('');const [contestant,setContestant]=useState('');const [tagline,setTagline]=useState('')
 useEffect(()=>{async function check(){if(supabase){const {data:{user}}=await supabase.auth.getUser();if(user){const {data}=await supabase.from('admin_roles').select('user_id').eq('user_id',user.id).maybeSingle();setAllowed(!!data)}}setLoading(false)}check()},[])
 async function saveStream(){if(!supabase)return;const {error}=await supabase.from('streams').insert({title,youtube_video_id:video,is_live:true});setStatus(error?.message||'Stream saved.');}
 async function addContestant(){if(!supabase||!contestant.trim())return;const {error}=await supabase.from('contestants').insert({name:contestant.trim(),slug:contestant.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-'),tagline});setStatus(error?.message||'Contestant added.');setContestant('');setTagline('')}
 if(loading)return <main className="container page-wrap">Checking permissions…</main>
 if(!allowed)return <main className="container page-wrap"><div className="empty-state"><Shield size={36}/><h2>Administrator access required</h2><p>Sign in with an account added to the admin_roles table. Admin access is enforced by database policies.</p><Link to="/login" className="btn btn-primary">Sign in</Link></div></main>
 return <main className="container page-wrap"><div className="page-intro"><div className="eyebrow">CONTROL ROOM</div><h1>Admin <em>dashboard</em></h1><p>Manage the live arena and fan community.</p></div>{status&&<div className="notice">{status}</div>}<div className="admin-grid"><section className="panel"><h3><Radio/> Live stream settings</h3><label>Stream title<input value={title} onChange={e=>setTitle(e.target.value)}/></label><label>YouTube video ID<input value={video} onChange={e=>setVideo(e.target.value)} placeholder="YouTube video ID only"/></label><button className="btn btn-primary" onClick={saveStream}>Publish live stream</button></section><section className="panel"><h3><Users/> Add contestant</h3><label>Contestant name<input value={contestant} onChange={e=>setContestant(e.target.value)} placeholder="Name"/></label><label>Tagline<input value={tagline} onChange={e=>setTagline(e.target.value)} placeholder="Short description"/></label><button className="btn btn-primary" onClick={addContestant}>Add contestant</button></section><section className="panel"><h3><BarChart3/> Platform overview</h3><p className="muted">Use Supabase table editor and SQL editor for moderation, voting rounds and advanced analytics. Additional admin controls are documented in README.</p></section></div></main>
}
function Footer(){return <footer className="footer"><div className="container footer-inner"><div className="brand"><span className="brand-mark"><Radio size={18}/></span><span>{brand}<small>THE FAN ARENA</small></span></div><p>Independent fan community. Not affiliated with or endorsed by the television show, broadcaster or its rights holders.</p><div className="footer-links"><Link to="/community">Community</Link><Link to="/voting">Fan voting</Link><Link to="/episodes">Episodes</Link><Link to="/privacy">Privacy</Link></div><small>© {new Date().getFullYear()} {brand}. Fan-made platform.</small></div></footer>}
export default function App(){return <><Header/><Routes><Route path="/" element={<Arena/>}/><Route path="/voting" element={<Voting/>}/><Route path="/episodes" element={<Episodes/>}/><Route path="/community" element={<Community/>}/><Route path="/login" element={<Auth/>}/><Route path="/register" element={<Auth register/>}/><Route path="/profile" element={<Profile/>}/><Route path="/admin" element={<Admin/>}/><Route path="*" element={<main className="container page-wrap"><h1>Page not found</h1><Link to="/" className="text-link">Return home</Link></main>}/></Routes><Footer/></>}
