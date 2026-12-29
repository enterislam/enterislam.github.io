const CACHE='first-step-offline-v33'
// Kept across site updates, so the voice model downloads only once.
const MODELS='first-step-voice-nvidia-1'
const SHELL=['./','./index.html','./home.css','./guide.js','./declaration.js?v=nvidia-1','./model-worker.js?v=nvidia-1','./icons.svg','./icon.svg','./icon-180.png','./fonts/Amiri-n-400-arabic.woff2','./fonts/Newsreader-n-300_600-latin.woff2','./fonts/Newsreader-n-300_600-latin-ext.woff2','./fonts/Newsreader-i-300_600-latin.woff2','./fonts/Newsreader-i-300_600-latin-ext.woff2','./fonts/Figtree-n-400_800-latin.woff2','./fonts/Figtree-n-400_800-latin-ext.woff2','./guides.css','./guides.js','./how-to-pray.html','./five-pillars-of-islam.html','./film.css','./film.js','./NOTICE']
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()))
})
// Remove voice models and runtime files saved by earlier versions.
async function removeOldModels(){
 for(const name of await caches.keys()){
  const cache=await caches.open(name)
  for(const request of await cache.keys())if(/whisper|moonshine|tilawi|\.jsep\./i.test(request.url))await cache.delete(request)
 }
}
self.addEventListener('activate',event=>{
 event.waitUntil(Promise.all([
  removeOldModels().catch(()=>{}),
  caches.keys().then(keys=>Promise.all(keys.filter(key=>/^first-step-(offline|voice)-/.test(key)&&key!==CACHE&&key!==MODELS).map(key=>caches.delete(key)))),
  self.clients.claim()
 ]))
})
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(url.origin!==self.location.origin||event.request.method!=='GET')return
 const immutable=url.pathname.includes('/models/')||url.pathname.includes('/vendor/')
 event.respondWith((async()=>{
  const cache=await caches.open(immutable?MODELS:CACHE)
  if(immutable){
   const saved=await cache.match(event.request)
   if(saved)return saved
  }
  try{
   const response=await fetch(event.request,immutable?{}:{cache:'no-cache'})
   if(response.ok)cache.put(event.request,response.clone()).catch(()=>{})
   return response
  }catch(error){
   const saved=await cache.match(event.request)
   if(saved)return saved
   throw error
  }
 })())
})
