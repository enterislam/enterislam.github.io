const $=s=>document.querySelector(s)
const icon=(node,name)=>node.innerHTML='<svg aria-hidden="true"><use href="icons.svg#'+name+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(i=>icon(i,i.dataset.icon))
function menu(open){
 $('#menu').setAttribute('aria-expanded',String(open))
 $('#navigation').classList.toggle('open',open)
 icon($('#menu i'),open?'chevron-up':'menu')
}
$('#menu').onclick=()=>menu(!$('#navigation').classList.contains('open'))
document.addEventListener('click',e=>{if(!e.composedPath().includes($('#menu')))menu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
function resize(on){
 document.documentElement.classList.toggle('large',on)
 $('#size').setAttribute('aria-pressed',String(on))
}
resize(localStorage.getItem('large')==='true')
$('#size').onclick=()=>{
 const on=!document.documentElement.classList.contains('large')
 resize(on);localStorage.setItem('large',on)
}
function current(){
 let id=''
 for(const section of document.querySelectorAll('article section')){
  if(section.getBoundingClientRect().top<=Math.max(160,innerHeight*.32))id=section.id
 }
 document.querySelectorAll('nav a[href^="#"]').forEach(a=>{
  if(a.hash==='#'+id)a.setAttribute('aria-current','location')
  else a.removeAttribute('aria-current')
 })
}
addEventListener('scroll',current,{passive:true})
current()
const voice=$('#voice'),seek=$('#position'),listen=$('#listen')
function showPlaying(){
 const label=voice.paused?'Listen in Arabic':'Pause'
 listen.querySelector('span').textContent=label
 listen.setAttribute('aria-label',label)
 icon(listen.querySelector('i'),voice.paused?'play':'pause')
}
function failure(){
 $('#status').textContent='The recording could not load. Check your connection or use the pronunciation guide below.'
 showPlaying()
}
function play(){
 $('#status').textContent='Loading audio…'
 voice.play().catch(e=>{if(e.name!=='AbortError')failure()})
}
listen.onclick=()=>voice.paused?play():voice.pause()
voice.onplay=showPlaying
voice.onplaying=()=>$('#status').textContent=''
voice.onpause=()=>{showPlaying();$('#status').textContent=''}
voice.onerror=failure
voice.onloadedmetadata=()=>{seek.max=voice.duration;seek.disabled=false}
voice.ontimeupdate=()=>seek.value=voice.currentTime
seek.oninput=()=>voice.currentTime=+seek.value
$('#restart').onclick=()=>{voice.currentTime=0;play()}
$('#speed').onclick=()=>{
 voice.playbackRate=voice.playbackRate===1?.75:1
 $('#speed').textContent=voice.playbackRate+'×'
 $('#speed').setAttribute('aria-pressed',String(voice.playbackRate!==1))
}
