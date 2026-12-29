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
