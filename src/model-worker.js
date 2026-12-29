import * as ort from 'onnxruntime-web/wasm'

// NVIDIA Arabic FastConformer (CTC). The model returns letter probabilities for
// every 80 ms of audio. The model file is OpenVoiceOS's int8 export with its ConvInteger
// layers rewritten as Conv, because browsers cannot run ConvInteger. The site knows the two sentences it is listening for, so it
// scores how well the audio fits each one instead of comparing a written transcript.
const FILES=new URL('./models/nvidia-arabic/',self.location.href).href
ort.env.wasm.wasmPaths=new URL('./vendor/',self.location.href).href
ort.env.wasm.numThreads=1

const BLANK=1024,HOP=160,FRAME_SAMPLES=1280,LEVEL=320
const FIRST='اشهدانلاالهالاالله'
const SECOND=['محمدارسولالله','محمداعبدهورسوله']
// How far the best match may be from what the model heard (0 is a perfect match).
const FIRST_LIMIT=2,SECOND_LIMIT=6
let model,loading

async function download(name,report){
 const response=await fetch(FILES+name)
 if(!response.ok)throw new Error('Could not load '+name)
 const total=+response.headers.get('content-length')
 if(!report||!total||!response.body)return response.arrayBuffer()
 const data=new Uint8Array(total),reader=response.body.getReader()
 let loaded=0,shown=-1
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  data.set(value,loaded);loaded+=value.length
  const percent=Math.round(loaded/total*100)
  if(percent!==shown){shown=percent;self.postMessage({type:'progress',percent})}
 }
 return data.buffer
}
async function joinParts(name,count,total){const data=new Uint8Array(total);let loaded=0,shown=-1;for(let part=1;part<=count;part++){const response=await fetch(FILES+name+".part"+part);if(!response.ok)throw new Error("Could not load "+name);const reader=response.body.getReader();for(;;){const {done,value}=await reader.read();if(done)break;data.set(value,loaded);loaded+=value.length;const percent=Math.floor(loaded/total*100);if(percent!==shown){shown=percent;self.postMessage({type:"progress",percent})}}}if(loaded!==total)throw new Error("Could not load "+name);return data.buffer}
function plain(text){
 return text.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
}
function loadModel(){
 loading??=create().catch(error=>{loading=null;throw error})
 return loading
}
async function create(){
 self.postMessage({type:'loading',message:'Take a breath. We’ll begin in a moment…'})
 const [vocab,mel,weights]=await Promise.all([download('vocab.json'),download('mel_basis_80x257.bin'),joinParts("nvidia_arabic_web_int8.onnx",7,131607571)])
 const pieces=[]
 for(const [piece,id] of Object.entries(JSON.parse(new TextDecoder().decode(vocab))))pieces[id]=piece
 const letters=pieces.slice(0,BLANK).map(piece=>piece==='<unk>'?null:plain(piece.replaceAll('▁','')))
 // Vowel marks may appear anywhere without changing the letters.
 const marks=[]
 pieces.slice(0,BLANK).forEach((piece,id)=>{if(/^[▁\u064B-\u065F\u0670]+$/.test(piece))marks.push(id)})
 const session=await ort.InferenceSession.create(weights,{executionProviders:['wasm']})
 model={session,pieces,letters,marks,mel:new Float32Array(mel)}
}

function trimSilence(audio){
 const levels=loudness(audio),threshold=peak(levels)*.05
 const first=levels.findIndex(level=>level>threshold)
 if(first<0)return audio
 let last=levels.length-1
 while(levels[last]<=threshold)last--
 return audio.slice(Math.max(0,first*LEVEL-4000),Math.min(audio.length,(last+1)*LEVEL+4000))
}
function loudness(audio){
 const levels=[]
 for(let start=0;start+LEVEL<=audio.length;start+=LEVEL){
  let sum=0
  for(let i=start;i<start+LEVEL;i++)sum+=audio[i]*audio[i]
  levels.push(Math.sqrt(sum/LEVEL))
 }
 return levels
}
const peak=values=>values.reduce((max,value)=>Math.max(max,Math.abs(value)),0)
function prepare(audio){
 const gain=.7/Math.max(1e-6,peak(audio))
 return trimSilence(audio.map(sample=>sample*gain))
}
// The middle of the longest pause of 0.2 seconds or more, or 0.
function longestPause(audio){
 const levels=loudness(audio),threshold=peak(levels)*.05
 let best=0,middle=0,start=-1
 for(let i=0;i<=levels.length;i++){
  if(i<levels.length&&levels[i]<=threshold){if(start<0)start=i;continue}
  if(start>15&&i<levels.length-15&&i-start>best){best=i-start;middle=Math.floor((start+i)/2)}
  start=-1
 }
 return best>=10?middle*LEVEL:0
}

function fft(re,im){
 const n=re.length
 for(let i=1,j=0;i<n;i++){
  let bit=n>>1
  for(;j&bit;bit>>=1)j^=bit
  j^=bit
  if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}
 }
 for(let size=2;size<=n;size<<=1){
  const angle=-2*Math.PI/size,half=size/2
  for(let k=0;k<half;k++){
   const wr=Math.cos(angle*k),wi=Math.sin(angle*k)
   for(let i=k;i<n;i+=size){
    const j=i+half,xr=re[j]*wr-im[j]*wi,xi=re[j]*wi+im[j]*wr
    re[j]=re[i]-xr;im[j]=im[i]-xi;re[i]+=xr;im[i]+=xi
   }
  }
 }
}
function features(audio){
 const count=Math.floor(audio.length/HOP)+1,data=new Float32Array(80*count),mel=model.mel
 const re=new Float64Array(512),im=new Float64Array(512),power=new Float64Array(257)
 for(let t=0;t<count;t++){
  re.fill(0);im.fill(0)
  for(let i=0;i<400;i++){
   const at=t*HOP+i-200
   if(at>=0&&at<audio.length)re[i+56]=(audio[at]-(at?.97*audio[at-1]:0))*(.5-.5*Math.cos(2*Math.PI*i/399))
  }
  fft(re,im)
  for(let k=0;k<257;k++)power[k]=re[k]*re[k]+im[k]*im[k]
  for(let m=0;m<80;m++){
   let sum=0
   for(let k=0;k<257;k++)sum+=mel[m*257+k]*power[k]
   data[m*count+t]=Math.log(sum+2**-24)
  }
 }
 for(let m=0;m<80;m++){
  const row=data.subarray(m*count,(m+1)*count)
  let mean=0,spread=0
  for(const value of row)mean+=value/count
  for(const value of row)spread+=(value-mean)**2
  const scale=Math.sqrt(spread/Math.max(1,count-1))+1e-5
  for(let t=0;t<count;t++)row[t]=(row[t]-mean)/scale
 }
 return {data,count}
}
async function listen(audio){
 const {data,count}=features(audio)
 const output=await model.session.run({audio_signal:new ort.Tensor('float32',data,[1,80,count]),length:new ort.Tensor('int64',BigInt64Array.from([BigInt(count)]),[1])})
 const {data:scores,dims}=output.logprobs
 const frames=dims[1],size=dims[2],best=new Float32Array(frames)
 let text='',previous=-1
 for(let f=0;f<frames;f++){
  let id=0
  for(let i=1;i<size;i++)if(scores[f*size+i]>scores[f*size+id])id=i
  best[f]=scores[f*size+id]
  if(id!==previous&&id!==BLANK)text+=model.pieces[id]
  previous=id
 }
 return {scores,frames,size,best,text:plain(text.replaceAll('▁',' ')).trim()}
}
// Finds the sentence anywhere in the audio. `gap` is how much less likely it is than
// the model's own best guess; `end` is the frame where the sentence finishes.
function match(heard,sentence){
 const {scores,frames,size,best}=heard,length=sentence.length,WORST=20
 const next=Array.from({length},(_,at)=>{
  const steps=[]
  model.letters.forEach((letters,id)=>{if(letters&&sentence.startsWith(letters,at))steps.push([at+letters.length,id])})
  return steps
 })
 let states=new Map([[0,[0,-1,0]]]),done=-WORST,end=frames
 for(let f=0;f<frames;f++){
  const score=id=>scores[f*size+id]-best[f],after=new Map()
  const put=(at,id,value)=>{
   if(value<-WORST)return
   const key=at*2048+id+1,old=after.get(key)
   if(!old||value>old[2])after.set(key,[at,id,value])
  }
  put(0,-1,0)
  for(const [at,id,value] of states.values()){
   put(at,-1,value+score(BLANK))
   if(id>=0)put(at,id,value+score(id))
   if(at<length)for(const [to,step] of next[at])if(step!==id)put(to,step,value+score(step))
   if(at)for(const mark of model.marks)if(mark!==id)put(at,mark,value+score(mark))
   if(at===length&&value>done){done=value;end=f}
  }
  states=after
 }
 for(const [at,,value] of states.values())if(at===length&&value>done){done=value;end=frames}
 return {gap:-done,end}
}
const secondGap=heard=>Math.min(...SECOND.map(sentence=>match(heard,sentence).gap))

async function check(audio){
 audio=prepare(audio)
 const whole=await listen(audio),opening=match(whole,FIRST)
 let first=opening.gap,second=secondGap(whole),text=whole.text
 // In one long recording the model can drop words, so it hears each part again alone.
 if(first>FIRST_LIMIT||second>SECOND_LIMIT){
  const cut=longestPause(audio)||(first<=FIRST_LIMIT?Math.min(audio.length,(opening.end+3)*FRAME_SAMPLES):0)
  const parts=cut?[audio.slice(0,cut),audio.slice(cut)].filter(part=>part.length>8000):[]
  const texts=[]
  for(const part of parts){
   const heard=await listen(prepare(part))
   first=Math.min(first,match(heard,FIRST).gap);second=Math.min(second,secondGap(heard))
   texts.push(heard.text)
  }
  if(texts.length)text=texts.join(' ')
 }
 return {text,first:first<=FIRST_LIMIT,second:second<=SECOND_LIMIT,gaps:[first,second]}
}
self.onmessage=async event=>{
 try{
  await loadModel()
  if(event.data.type==='load')self.postMessage({type:'ready'})
  if(event.data.type==='transcribe'){
   self.postMessage({type:'transcribing'})
   self.postMessage({type:'result',...await check(new Float32Array(event.data.audio))})
  }
 }catch(error){self.postMessage({type:'error',message:error.message||String(error)})}
}
