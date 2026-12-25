'use strict'
// The away-from-home version: reads the private repo, leaves changes there for the Mac to pick up.
let ops=JSON.parse(localStorage.getItem('vault-ops')||'[]'),gated=false
const keepOps=()=>localStorage.setItem('vault-ops',JSON.stringify(ops)),later="Sent. It'll show up once your Mac's on.",wait_=n=>new Promise(r=>setTimeout(r,n))
// Show changes right away, until the Mac has made them for real.
function apply({u,b}){const[k,a,t]=u.split('/')
 if(k=='project'&&!a){if(!proj(b.id))L.projects.unshift({id:b.id,title:b.title,folder:b.folder||undefined,tracks:[]});return}
 const p=proj(a);if(!p)return
 if(k=='project'){if(b.trash)L.projects=L.projects.filter(x=>x!=p);if(b.title)p.title=b.title;if('folder'in b)p.folder=b.folder||undefined}
 if(k=='track'){const i=p.tracks.findIndex(x=>x.id==t),x=p.tracks[i];if(!x)return;if(b.title)x.title=b.title;if('notes'in b)x.notes=b.notes;const to=b.to&&proj(b.to);if(b.trash||to){p.tracks.splice(i,1);to&&to.tracks.push(x)}}
}
load=async function(){
 if(gated)return false
 let r;try{r=await fetch('library')}catch{r=new Response('',{status:503})}
 if(r.status==401||r.status==404){gate(r.status==404&&await peek('key')?"That key can't open your songs. Check that it's allowed to use vault-songs.":'');return false}
 if(!r.ok){toast(r.status==409?"Your songs aren't in the cloud yet. Open Vault on your Mac.":"Can't reach your songs. Check your connection.");return false}
 const how=r.headers.get('X-Vault');L=await r.json()
 if(how=='live'){const w=new Set(L.waiting);ops=ops.filter(o=>w.has(o.id)||Date.now()-o.at<60000);keepOps()}
 ops.forEach(apply)
 if(how=='key'&&!sheet.open)open('Your key stopped working',h('p.soft',{css:'margin-bottom:14px'},'Saved songs still play. Paste a new key to get the rest.'),keyForm())
 return true
}
const b64=b=>new Promise((ok,no)=>{const f=new FileReader;f.onload=()=>ok(f.result.slice(f.result.indexOf(',')+1));f.onerror=no;f.readAsDataURL(b)})
async function put(name,blob,note){
 const k=await peek('key'),body=JSON.stringify({message:'From phone',content:await b64(blob),branch:await branch()})
 for(let i=0;;i++){
  const[s]=await new Promise(done=>{const x=new XMLHttpRequest;x.open('PUT',`${REPO}/contents/inbox/${name}`);x.setRequestHeader('Authorization','Bearer '+k);x.setRequestHeader('Accept','application/vnd.github+json');x.upload.onprogress=e=>note?.(e.total?e.loaded/e.total:0);x.onload=()=>done([x.status]);x.onerror=()=>done([0]);x.send(body)})
  if(s==201||s==200)return
  // 422 after a retry means the first try did land.
  if(s==422&&i)return
  if(i<5&&(s==409||s==0||s>=500)){await wait_(700*(i+1));continue}
  throw s==401?'Your key stopped working. Make a new one.':s==403||s==404?"Your key can only read. Make one with Contents set to read and write.":'No connection. Try again in a bit.'
 }
}
const newOp=()=>Date.now()+'-'+Math.random().toString(36).slice(2,8),textBlob=o=>new Blob([JSON.stringify(o)])
async function queue(u,b){const id=newOp();await put(id+'.json',textBlob({u,b}));const o={id,u,b,at:Date.now()};ops.push(o);keepOps();return o}
post=async function(u,b={}){
 if(u=='project')b={...b,id:crypto.randomUUID().toUpperCase()}
 try{const o=await queue(u,b);if(!await load())apply(o);draw();if(full.open)now()?big():full.close();return{id:b.id}}catch(e){toast(typeof e=='string'?e:"That didn't save.");return null}
}
render=async function(u,b){if(busy)return toast('Still working on the last one.');busy=true;toast('Sending…',1);let s='Your Mac will make it next time Vault is open.';try{await queue(u,b)}catch(e){s=typeof e=='string'?e:"That didn't send."}busy=false;toast(s)}
const PART=10e6
send=async function(files,id,inp){
 if(busy||!files.length)return;busy=true;const bad=[];let n=0
 for(const f of files){n++;const op=newOp(),parts=Math.max(1,Math.ceil(f.size/PART)),tell=x=>toast(`Sending ${n} of ${files.length} · ${x*100|0}%`,1);tell(0)
  try{if(!f.size)throw'The file was empty.';if(parts>100)throw'Too big to send.'
   for(let i=0;i<parts;i++)await put(`${op}.${i}.bin`,f.slice(i*PART,(i+1)*PART),x=>tell((i+x)/parts))
   await put(op+'.json',textBlob({u:'upload/'+id,b:{name:f.name,parts:String(parts)}}))
  }catch(e){bad.push(`${f.name}: ${typeof e=='string'?e:'not sent'}`)}}
 inp.value='';busy=false;if(bad.length){toast('Some files were not sent.');open('Not sent',bad.map(b=>h('p.soft',{css:'margin-bottom:8px'},b)),h('div.bar',null,h('button.btn.dark',{on:shut},'OK')))}else toast(later)
}
// The key
function keyForm(){
 const i=h('input',{type:'password',placeholder:'Paste your key','aria-label':'Key',autocomplete:'off',autocapitalize:'off',spellcheck:'false'}),m=h('p.soft',{css:'min-height:1.4em;margin-bottom:10px',role:'status'}),go=h('button.btn.dark',{type:'submit'},'Open my Vault')
 const f=h('form.key',null,i,m,go)
 f.onsubmit=async e=>{e.preventDefault();const k=i.value.trim();if(!k)return;go.disabled=true;m.textContent='Checking…'
  try{const r=await gh('',false,k);if(r.ok&&(await r.json()).private){await stash('key',k);navigator.storage?.persist?.();return location.reload()}
   m.textContent=r.status==401?"GitHub doesn't know that key. Copy it again.":r.status==404?"That key isn't allowed to use vault-songs.":r.ok?"Stopped: vault-songs isn't private.":"GitHub didn't answer. Try again."
  }catch{m.textContent='No connection. Try again.'}go.disabled=false}
 return f
}
function gate(why){
 gated=true;$('add').hidden=true
 const url='https://github.com/settings/personal-access-tokens/new?name=Vault+phone&description=Opens+my+songs&contents=write'
 page.replaceChildren(h('div.gate',null,h('h1',null,'Vault'),why?h('p',{css:'margin:14px 0'},why):null,
  navigator.standalone===false?h('p',{css:'margin:14px 0'},'First tap Share, then Add to Home Screen, and open Vault from there.'):null,
  h('p.soft',{css:'margin:14px 0'},'Your songs are private, so this phone needs a key. You only do this once.'),
  h('ol.soft',null,h('li',null,h('a',{href:url,target:'_blank',rel:'noopener noreferrer'},'Make a key on GitHub')),h('li',null,'Pick “Only select repositories”, then vault-songs'),h('li',null,'Under Permissions, set Contents to read and write'),h('li',null,'Generate it, copy it, and paste it here')),keyForm()))
}
// Get the next song ready, so it plays on with the screen locked.
au.addEventListener('playing',()=>{const n=now(),t=n&&n.p.tracks[n.p.tracks.findIndex(t=>t.id==n.t.id)+1];if(t)fetch(src(n.p.id,t.id)).then(r=>r.body?.cancel()).catch(()=>{})})
;(async()=>{
 if(!('serviceWorker'in navigator)||!window.isSecureContext)return page.replaceChildren(h('p',null,"This browser can't open Vault. Try Safari or Chrome."))
 const s=navigator.serviceWorker;await s.register('sw.js')
 if(!s.controller){await Promise.race([new Promise(r=>s.addEventListener('controllerchange',r,{once:true})),wait_(8000)]);if(!s.controller)return location.reload()}
 await look();if(await load())draw()
})().catch(()=>toast("Vault couldn't start. Close it and open it again."))
