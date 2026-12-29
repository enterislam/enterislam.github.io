const startButton=document.querySelector('#startVoice')
const finishButton=document.querySelector('#stopVoice')
const feedback=document.querySelector('#voiceFeedback')
const resultCard=document.querySelector('#voiceResult')
const resultAnswer=document.querySelector('#voiceResultAnswer')
const resultTitle=document.querySelector('#voiceResultTitle')
const resultMessage=document.querySelector('#voiceResultMessage')
const transcript=document.querySelector('#transcript')
const recordingVisual=document.querySelector('#recordingVisual')
const recordTime=document.querySelector('#recordTime')
let worker,recorder,stream,recorded=[],recordingTimer,clockTimer,busy=false
let modelReady=false,loadRetries=0

function modelFailure(message){
 const wasLoading=!modelReady
 worker?.terminate();worker=null;modelReady=false
 if(wasLoading&&loadRetries<1){
  loadRetries++
  setFeedback('Just a little longer…')
  ensureWorker()
  worker.postMessage({type:'load'})
  return
 }
 busy=false;restoreStartButton()
 setFeedback(wasLoading?'The voice check could not start. Close other Enter Islam tabs, then try again.':'The voice check stopped. Please record again.')
 const details=document.createElement('details')
 const summary=document.createElement('summary')
 summary.textContent='Error details'
 const reason=document.createElement('p')
 reason.textContent=String(message||'No additional error information was supplied.')
 details.append(summary,reason);feedback.append(details)
 console.error('Voice model '+(wasLoading?'loading':'recognition')+' error:',message)
}

function setFeedback(message){feedback.hidden=false;feedback.textContent=message}
function resetResult(){
 resultCard.hidden=true
 resultCard.removeAttribute('data-kind')
 resultCard.querySelector('details').open=false
 recordingVisual.hidden=true
 finishButton.hidden=true
 startButton.hidden=false
 transcript.textContent=''
 startButton.querySelector('span').textContent='Say the Shahada'
}
function showResult({text,first,second}){
 transcript.textContent=text.trim()||'No words recognized'
 document.querySelector('#firstPartStatus').textContent=first?'Heard':'Not clear'
 document.querySelector('#secondPartStatus').textContent=second?'Heard':'Not clear'
 document.querySelector('#firstPart').dataset.detected=String(first)
 document.querySelector('#secondPart').dataset.detected=String(second)
 if(first&&second){
  resultCard.dataset.kind='heard'
  resultAnswer.textContent='YES'
  resultTitle.textContent='We heard both statements'
  resultMessage.textContent='If you said these words sincerely and believe them, you are now a Muslim. Welcome to Islam.'
 }else{
  resultCard.dataset.kind='unclear'
  resultAnswer.textContent='NOT CLEAR'
  resultTitle.textContent='We could not hear both statements clearly'
  resultMessage.textContent='This is only about the recording, not your faith. If you said both statements sincerely and believe them, you are a Muslim, even if your pronunciation was not perfect. You can also record again.'
 }
 resultCard.hidden=false
 startButton.querySelector('span').textContent='Record again'
 feedback.hidden=true
 resultCard.scrollIntoView({behavior:'smooth',block:'nearest'})
}
function stopRecordingVisual(){
 clearInterval(clockTimer)
 recordingVisual.hidden=true
 finishButton.hidden=true
 startButton.hidden=false
}
function restoreStartButton(){
 stopRecordingVisual()
 startButton.disabled=false
 startButton.querySelector('span').textContent='Say the Shahada'
}
async function ensureOfflineCache(){
 if(!('serviceWorker' in navigator))return
 try{
  const registration=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'})
  registration.update().catch(()=>{})
  await navigator.serviceWorker.ready
  if(!navigator.serviceWorker.controller){
   await Promise.race([
    new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true})),
    new Promise(resolve=>setTimeout(resolve,5000))
   ])
  }
 }catch(error){console.warn('Offline cache unavailable',error)}
}
function ensureWorker(){
 if(worker)return
 worker=new Worker('model-worker.js?v=nvidia-1',{type:'module'})
 worker.onmessage=event=>{
  const data=event.data
  if(data.type==='loading')setFeedback(data.message)
  if(data.type==='progress')setFeedback('Getting ready to listen… '+data.percent+'%')
 if(data.type==='ready'){modelReady=true;beginRecording()}
  if(data.type==='transcribing')setFeedback('Thank you. Listening back to your words…')
  if(data.type==='result'){
   busy=false;startButton.disabled=false
   showResult(data)
  }
  if(data.type==='error'){
   modelFailure(data.message)
  }
 }
 worker.onerror=error=>{
  modelFailure(error.message)
 }
}
async function beginRecording(){
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false})
  recorded=[]
  recorder=new MediaRecorder(stream)
  recorder.ondataavailable=event=>{if(event.data.size)recorded.push(event.data)}
  recorder.onstop=processRecording
  recorder.start()
  startButton.hidden=true
  finishButton.hidden=false
  recordingVisual.hidden=false
  const started=Date.now()
  recordTime.textContent='0:00'
  clockTimer=setInterval(()=>{
   const seconds=Math.floor((Date.now()-started)/1000)
   recordTime.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  },250)
  setFeedback('Say both lines, then tap “Finish recording”.')
  recordingTimer=setTimeout(()=>finishRecording(),40000)
 }catch(error){
  busy=false;restoreStartButton()
  setFeedback(error.name==='NotAllowedError'?'Microphone access was denied. Allow it in your browser settings and try again.':'The microphone could not start. You can still say the Shahada aloud using the words above.')
 }
}
function finishRecording(){
 if(!recorder||recorder.state!=='recording')return
 clearTimeout(recordingTimer)
 stopRecordingVisual()
 startButton.disabled=true
 startButton.querySelector('span').textContent='Checking recording…'
 recorder.stop()
 stream?.getTracks().forEach(track=>track.stop())
 setFeedback('Thank you. Listening back to your words…')
}
async function processRecording(){
 try{
  const blob=new Blob(recorded,{type:recorder.mimeType})
  recorded=[]
  if(!blob.size)throw new Error('Recording too short')
  const context=new AudioContext()
  const decoded=await context.decodeAudioData(await blob.arrayBuffer())
  await context.close()
  if(decoded.duration<1)throw new Error('Recording too short')
  const offline=new OfflineAudioContext(1,Math.ceil(decoded.duration*16000),16000)
  const source=offline.createBufferSource()
  source.buffer=decoded
  source.connect(offline.destination)
  source.start()
  const resampled=await offline.startRendering()
  const audio=resampled.getChannelData(0).slice()
  const energy=audio.reduce((sum,sample)=>sum+sample*sample,0)/audio.length
  if(energy<0.000016)throw new Error('No clear speech')
  worker.postMessage({type:'transcribe',audio:audio.buffer},[audio.buffer])
 }catch(error){
  busy=false;restoreStartButton()
  setFeedback(error.message==='No clear speech'?'No clear speech was heard. Try again closer to the microphone.':'The recording could not be read. Please try again, or say the words using the guide above.')
  console.error(error)
 }
}
if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder||!window.AudioContext){
 startButton.disabled=true
 setFeedback('This browser cannot use the on-device voice check. You can still say the Shahada aloud using the words above.')
}else{
 ensureOfflineCache()
 startButton.onclick=async()=>{
  if(busy)return
  busy=true;startButton.disabled=true
  loadRetries=0
  resetResult()
  document.querySelector('#voice').pause()
  setFeedback('Take a breath. We’ll begin in a moment…')
  await ensureOfflineCache()
  ensureWorker()
  worker.postMessage({type:'load'})
 }
 finishButton.onclick=finishRecording
}
