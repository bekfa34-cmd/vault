// Shared by the page and its service worker: the key on this phone, and requests to the private repo.
const LOCAL=/^(localhost|127\.0\.0\.1)$/.test(location.hostname),REPO=(LOCAL?'/gh':'https://api.github.com')+`/repos/${LOCAL?'bekfa34-cmd':location.hostname.split('.')[0]}/vault-songs`
const kv=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('vault',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onerror=()=>no(o.error);o.onsuccess=()=>{const d=o.result,t=d.transaction('kv',mode),r=f(t.objectStore('kv'));t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=t.onerror=()=>{d.close();no(t.error)}}})
const peek=k=>kv('readonly',s=>s.get(k)),stash=(k,v)=>kv('readwrite',s=>s.put(v,k))
// Another branch is only for testing on this Mac.
const branch=async()=>LOCAL&&await peek('branch')||'main'
async function gh(path,raw,with_){const k=with_||await peek('key');return k?fetch(REPO+path,{cache:'no-store',headers:{Authorization:'Bearer '+k,Accept:raw?'application/vnd.github.raw':'application/vnd.github+json'}}):new Response('',{status:401})}
