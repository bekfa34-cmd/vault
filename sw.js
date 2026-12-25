// Turns the app's own addresses into files from the private repo, and keeps copies on the phone.
importScripts('gh.js')
const SHELL='vault-shell-1',FILES='vault-files-1',RECENT='vault-recent',MAX=12
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(['./','gh.js','cloud.js','icon.png','manifest.webmanifest'])).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>/^vault-(shell|files)-/.test(n)&&n!=SHELL&&n!=FILES).map(n=>caches.delete(n)))).then(()=>self.clients.claim())))
const path=async(p,raw=true)=>gh(`/contents/${p.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(await branch())}`,raw)
async function library(r){
  const c=await caches.open(FILES),old=async why=>{const o=await c.match('library');return o&&new Response(o.body,{headers:{'Content-Type':'application/json','X-Vault':why}})}
  try{
    // One tree, so the list and the waiting changes always belong together.
    const t=await gh(`/git/trees/${encodeURIComponent(await branch())}?recursive=1`)
    if(t.status==401||t.status==404)return await old('key')||new Response('',{status:t.status})
    if(!t.ok)throw 0
    const all=(await t.json()).tree,f=all.find(x=>x.path=='library.json');if(!f)return new Response('',{status:409})
    const b=await gh('/git/blobs/'+f.sha,true);if(!b.ok)throw 0
    const j=await b.json();j.waiting=all.filter(x=>/^inbox\/.*\.json$/.test(x.path)).map(x=>x.path.slice(6,-5))
    const s=JSON.stringify(j);await c.put('library',new Response(s));return new Response(s,{headers:{'Content-Type':'application/json','X-Vault':'live'}})
  }catch(e){return await old('offline')||new Response('',{status:503})}
}
const loading=new Map
// Whole song, once, however many pieces the player asks for.
async function whole(url,id,saving){
  const hit=await(await caches.open('songs')).match(url)||await(await caches.open(RECENT)).match(id);if(hit)return hit.blob()
  if(!loading.has(id))loading.set(id,(async()=>{const r=await path(`songs/${id}.m4a`);if(!r.ok)throw r.status;return new Blob([await r.arrayBuffer()],{type:'audio/mp4'})})().finally(()=>loading.delete(id)))
  const b=await loading.get(id)
  if(!saving)try{const c=await caches.open(RECENT);await c.put(id,new Response(b,{headers:{'Content-Type':'audio/mp4'}}));const k=await c.keys();for(const x of k.slice(0,-MAX))await c.delete(x)}catch{}
  return b
}
async function song(r){
  const url=r.url.split('?')[0]
  let b;try{b=await whole(url,url.split('/').pop(),r.headers.get('X-Save'))}catch(s){return new Response('',{status:s>0?s:503})}
  const type='audio/mp4',m=/^bytes=(\d*)-(\d*)$/.exec(r.headers.get('range')||'')
  if(!m||(!m[1]&&!m[2]))return new Response(b,{headers:{'Content-Type':type,'Content-Length':b.size,'Accept-Ranges':'bytes'}})
  const a=m[1]?+m[1]:Math.max(0,b.size-m[2]),z=m[1]&&m[2]?Math.min(+m[2],b.size-1):b.size-1
  if(a>z)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${b.size}`}})
  return new Response(b.slice(a,z+1,type),{status:206,headers:{'Content-Type':type,'Content-Length':z-a+1,'Content-Range':`bytes ${a}-${z}/${b.size}`,'Accept-Ranges':'bytes'}})
}
const TYPES={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',ttf:'font/ttf',otf:'font/otf'}
async function kept(r,p){
  const c=await caches.open(FILES),o=await c.match(r.url);if(o)return o
  try{const n=await path(p);if(!n.ok)return new Response('',{status:n.status})
    const x=new Response(await n.blob(),{headers:{'Content-Type':TYPES[p.split('.').pop().toLowerCase()]||'application/octet-stream'}});await c.put(r.url,x.clone()).catch(()=>{});return x
  }catch{return new Response('',{status:503})}
}
async function fresh(r){const c=await caches.open(SHELL);try{const n=await fetch(r,{signal:AbortSignal.timeout(6000)});if(n.ok)c.put(r.url,n.clone());return n}catch(e){const o=await c.match(r.url,{ignoreSearch:true});if(o)return o;throw e}}
self.addEventListener('fetch',e=>{
  const r=e.request,s=self.registration.scope;if(r.method!='GET'||!r.url.startsWith(s))return
  const u=new URL(r.url),p=decodeURIComponent(u.href.split('?')[0].slice(s.length)),v=u.searchParams.get('v')
  e.respondWith(p=='library'?library(r):p.startsWith('audio/')?song(r):p.startsWith('cover/')?kept(r,`covers/${p.slice(6)}/${v}.jpg`):/^(inspo|fonts)\//.test(p)?kept(r,p):fresh(r))
})
