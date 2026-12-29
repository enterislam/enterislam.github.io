(()=>{const html=document.documentElement,root=document.querySelector('.walk'),choose=document.querySelector('#film');
// People whose device asks for less movement see still pictures first and can turn the film on here.
const keep=on=>{try{on?localStorage.setItem('film','on'):localStorage.removeItem('film')}catch{}};
choose?.addEventListener('click',()=>{if(html.classList.contains('live')){keep(false);location.reload();return}keep(true);html.classList.add('live');film();root.scrollIntoView({behavior:'instant'})});
if(root&&html.classList.contains('live'))film();
function film(){
const frame=root.querySelector('.frame'),cv=root.querySelector('canvas'),cx=cv.getContext('2d'),veil=root.querySelector('.veil'),items=[...root.querySelectorAll('.walkSteps>li')],D=root.dataset,SEQ=D.seq.split(',').map(Number),N=SEQ.length,CUTS=D.cuts.split(',').map(Number);
const keys=items.map(li=>li.dataset.f.split(';').map(x=>x.split(':').map(Number)));
const dir=Math.min(innerWidth,innerHeight)<700||navigator.connection?.saveData?'film/s/':'film/l/';
// Downloaded pictures stay packed. Only the few around the place on screen are unpacked, so a phone does not run out of memory.
const files=new Map,tries=new Map,bits=new Map,opening=new Set;let busy=0,here=0,awake=false,cur=null,dirty=true,raf=0,moved=0,rest=0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function wanted(){let best=-1,score=1e9;const test=(d,s)=>{const p=SEQ[d];if(s<score&&!files.has(p)&&(tries.get(p)||0)<3){score=s;best=p}};
 for(let k=0;k<=90;k++){if(k>=score)break;if(here+k<N)test(here+k,k);if(here-k>=0)test(here-k,k*1.5)}
 for(let d=0;d<N;d+=14)test(d,24+Math.abs(d-here)*.05);return best}
function fetchMore(){if(!awake)return;while(busy<6){const p=wanted();if(p<0)return;busy++;files.set(p,null);
 fetch(dir+String(p).padStart(3,'0')+'.webp?'+D.v).then(r=>{if(!r.ok)throw 0;return r.blob()}).then(b=>{files.set(p,b);open_()},()=>{files.delete(p);tries.set(p,(tries.get(p)||0)+1)}).finally(()=>{busy--;setTimeout(fetchMore,tries.get(p)?800:0)})}}
function unpack(p){const b=files.get(p);if(!b||bits.has(p)||opening.has(p))return;opening.add(p);createImageBitmap(b).then(m=>{bits.set(p,m);dirty=true;kick()},()=>files.delete(p)).finally(()=>opening.delete(p))}
function open_(){const keep=new Set;let first=-1;for(let k=0;k<=26;k++)for(const d of k?[here+k,here-k]:[here]){if(d<0||d>=N)continue;const p=SEQ[d];keep.add(p);if(k<=12)unpack(p);if(first<0&&files.get(p))first=p}
 if(first<0||!bits.has(first)){const n=nearest(here,...part(here),p=>files.get(p));if(n>=0){unpack(SEQ[n]);keep.add(SEQ[n])}}
 for(const[p,m]of bits)if(!keep.has(p)&&bits.size>12&&p!==shown){m.close();bits.delete(p)}}
let shown=-1;
function part(f){let lo=0,hi=N-1;for(const c of CUTS)if(f<c){hi=Math.min(hi,Math.floor(c))}else lo=Math.max(lo,Math.ceil(c));return[lo,hi]}
function nearest(i,lo,hi,ok){for(let d=0;d<N;d++){const a=i-d,b=i+d;if(a<lo&&b>hi)break;if(a>=lo&&a<=hi&&ok(SEQ[a]))return a;if(b<=hi&&b>=lo&&ok(SEQ[b]))return b}return-1}
function target(){const vh=innerHeight,tall=innerWidth<=900&&vh>innerWidth,mid=vh*(tall?(innerWidth>=600?.78:.68):.5),box=items.map((li,i)=>{const r=li.getBoundingClientRect(),h=r.height-(i===items.length-1?vh*(tall?.2:.45):0),m=Math.min(h,vh*1.55)*.14;return[r.top+m,r.top+h-m,r.top]});let f=keys[0][0][1],on=0;
 for(let i=0;i<items.length;i++){const[a,b,t]=box[i],k=keys[i];if(t<mid)on=i;if(mid<a)break;const p=clamp((mid-a)/(b-a),0,1);let j=0;while(j<k.length-2&&p>k[j+1][0])j++;const u=k[j],w=k[j+1];f=u[1]+(w[1]-u[1])*clamp((p-u[0])/(w[0]-u[0]||1),0,1);
  // between two steps the film goes on, so nothing ever jumps
  if(p>=1&&items[i+1]){const end=k[k.length-1][1];f=end+(keys[i+1][0][1]-end)*clamp((mid-b)/(box[i+1][0]-b),0,1)}}
 items.forEach((li,i)=>li.classList.toggle('on',i===on));return f}
function draw(f){const[lo,hi]=part(f),a=clamp(Math.floor(f),lo,hi),b=Math.min(hi,a+1),t=clamp(f-a,0,1),A=nearest(a,lo,hi,p=>bits.has(p));
 if(A>=0){const m=bits.get(SEQ[A]);if(cv.width!==m.width){cv.width=m.width;cv.height=m.height}cx.globalAlpha=1;cx.drawImage(m,0,0);shown=SEQ[A];const n=bits.get(SEQ[b]);if(A===a&&b!==a&&n&&t>.02){cx.globalAlpha=t;cx.drawImage(n,0,0);cx.globalAlpha=1}frame.classList.add('ready')}
 // a cloth passes in front while the place changes
 let c=9;for(const q of CUTS)if(Math.abs(f-q)<Math.abs(c*7))c=(f-q)/7;if(Math.abs(c)<1){veil.style.visibility='visible';veil.style.transform=`translateX(${-c*130}%)`}else veil.style.visibility='hidden';D.frame=f.toFixed(2);D.shown=A;D.open=bits.size}
function tick(){raf=0;let t=target();if(performance.now()-moved>160)t=Math.round(t);if(cur===null)cur=t;const d=t-cur;cur=Math.abs(d)<.03||Math.abs(d)>70?t:cur+d*.2;const h=clamp(Math.round(cur),0,N-1);if(h!==here){here=h;open_();fetchMore()}if(dirty||d){dirty=false;draw(cur)}if(cur!==t)kick()}
function kick(){if(!raf)raf=requestAnimationFrame(tick)}
const again=()=>{dirty=true;kick()};addEventListener('scroll',()=>{moved=performance.now();clearTimeout(rest);rest=setTimeout(again,190);kick()},{passive:true});addEventListener('resize',again);
// a text taller than the screen stops at its last line, so all of it can be read
const ro=new ResizeObserver(es=>{for(const e of es)e.target.parentNode.style.setProperty('--h',Math.ceil(e.target.offsetHeight)+'px');again()});items.forEach(li=>ro.observe(li.firstElementChild));
const io=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){io.disconnect();awake=true;fetchMore()}},{rootMargin:'1200px'});io.observe(root);kick()}})()
