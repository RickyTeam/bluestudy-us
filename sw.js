
'use strict';
const version='407983e7007f';
const core='tao-shell-'+version;
const media='tao-media-1';
const pre=["/","/manifest.webmanifest","/favicon.svg","/assets/pic/bloom.webp","/assets/pic/dawn.webp","/static/year.a2fd8af9fbf6.json","/app-icons/taotao-152.png","/app-icons/taotao-180.png"];
const inProgress=new Map();
const relativeURL=p=>new URL(p,self.location.origin).href;
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(core);
    await cache.addAll(pre.map(path=>new Request(relativeURL(path),{cache:path==='/'?'default':'force-cache',credentials:'omit'})));
    const dataPath=pre.find(v=>v.startsWith('/static/year.'));
    const valid=async(name,response)=>{
       if(!response||response.status!==200||response.redirected)return false;
       if(name==='/'){
         const html=await response.text();
         return html.includes('data-release="'+version+'"')&&html.includes(dataPath)
       }
       const sum=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
       return name.includes('.'+[...new Uint8Array(sum).slice(0,6)].map(v=>v.toString(16).padStart(2,'0')).join('')+'.')
    };
    for(const path of ['/',dataPath]){
       const url=relativeURL(path);
       if(await valid(path,await cache.match(url)))continue;
       const r=await fetch(url,{cache:'reload',credentials:'omit'});
       if(!await valid(path,r.clone()))throw Error('Release data is still being published.');
       await cache.put(url,r)
    }
    await self.skipWaiting()
  })())
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const k of await caches.keys())if(k.startsWith('tao-shell-')&&k!==core)await caches.delete(k);
    await self.clients.claim()
  })())
});
self.addEventListener('message',e=>{
  if(e.data==='activate-tao-update')e.waitUntil(self.skipWaiting())
});
function ranged(req,source){
  const value=req.headers.get('Range');
  if(!value||source.status!==200)return source;
  const match=/^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if(!match||(!match[1]&&!match[2]))return source;
  return source.arrayBuffer().then(arr=>{
    const length=arr.byteLength;
    let first=match[1]?Number(match[1]):Math.max(0,length-Number(match[2]));
    const last=match[1]&&match[2]?Math.min(Number(match[2]),length-1):length-1;
    if(first>last||first>=length)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}});
    const h=new Headers({'Content-Type':source.headers.get('Content-Type')||'audio/mpeg','Accept-Ranges':'bytes','Content-Length':String(last-first+1),'Content-Range':'bytes '+first+'-'+last+'/'+length});
    return new Response(arr.slice(first,last+1),{status:206,statusText:'Partial Content',headers:h})
  })
}
async function mediaResponse(req){
  const url=req.url;
  let c=null;
  try{
    c=await caches.open(media);
    const hit=await c.match(url);
    if(hit&&hit.status===200)return ranged(req,hit)
  }catch(e){}
  if(!inProgress.has(url)){
    const q=(async()=>{
      const r=await fetch(url,{credentials:'omit'});
      if(r.status===200&&c&&!r.redirected&&!/text\/html/i.test(r.headers.get('Content-Type')||'')){
        try{await c.put(url,r.clone())}catch(e){}
      }
      return r
    })().finally(()=>inProgress.delete(url));
    inProgress.set(url,q)
  }
  const response=(await inProgress.get(url)).clone();
  return ranged(req,response)
}
async function openApp(req){
  let cached;
  try{cached=await caches.match(relativeURL('/'),{cacheName:core})}catch(e){}
  // The worker and its versioned scripts are replaced together, even on a poor connection.
  if(cached)return cached;
  return fetch(req)
}
async function coreFile(req){
  try{
    const obj=await caches.match(req.url,{cacheName:core});
    if(obj)return ranged(req,obj)
  }catch(e){}
  return fetch(req)
}
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const u=new URL(req.url);
  if(u.origin!==location.origin)return;
  if(req.mode==='navigate'&&['/','/index.html'].includes(u.pathname)){event.respondWith(openApp(req));return}
  if(pre.includes(u.pathname)&&!u.search){event.respondWith(coreFile(req));return}
  if(!u.search&&/^\/assets\/(?:(?:a|b)\/[0-9a-f]{16}\.mp3|words\/[a-zA-Z0-9_-]+\.png|pic\/[a-zA-Z0-9_-]+\.webp)$/.test(u.pathname)){
     event.respondWith(mediaResponse(req).catch(()=>fetch(req)))
  }
});
