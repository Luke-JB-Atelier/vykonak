/* Exemplar controls. Only numeric material/size settings persist; camera frames do not. */
(()=>{'use strict';
const $=s=>document.querySelector(s),key='vykonak-light-instances-v1';
let state={method:'sweep',profile:null},selection=null;
try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved){state.profile=CounterInstances.validate(saved.profile)?saved.profile:null;state.method=saved.method==='instances'&&state.profile?'instances':'sweep';}}catch{}
const box=document.createElement('div');box.className='counter-instance-settings';
box.innerHTML='<label class="counter-resolution"><span>Způsob počítání</span><select id="counterMethod"><option value="sweep">Přejezd kamerou (původní)</option><option value="instances">Světlé díly podle vzoru (test)</option></select></label><button id="counterCalibratePiece" type="button">Ukázat jeden vzorový kus</button><p id="counterCalibrationStatus" role="status"></p><small>Nový režim počítá viditelné díly v celém aktuálním záběru. Ukaž celý díl, který se nedotýká ostatních. Potvrzené kusy si pamatuje i při výpadku. Žluté značky právě ověřuje; dlouho zakrytý kus označí jako nejistý. Po odebrání počkej na opakované ověření prázdného místa. Nejde o naučený univerzální model; podobný cizí předmět se může splést.</small>';
$('#counterOptions .counter-options-content').prepend(box);
function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch{$('#counterCalibrationStatus').textContent='Nastavení se nepodařilo uložit.';}}
function render(){
 $('#counterMethod').value=state.method;
 $('#counterCalibrationStatus').textContent=state.profile?'Vzor uložený v tomto zařízení. Při změně vzdálenosti nebo materiálu ho vyber znovu.':'Vzor zatím není vybraný.';
 $('#counterSweepReset').textContent=state.method==='instances'?'Spočítat viditelné kusy':'Spočítat spodky';
}
window.CounterInstanceSettings={get:()=>({method:state.method,profile:state.profile})};
function finish(resume){
 if(!selection)return;const s=selection;selection=null;s.canvas.remove();s.cancel.remove();s.pixels=null;
 if(resume&&!$('#counterSheet').hidden){s.video.play().then(()=>{if(state.profile&&state.method==='instances')$('#counterSweepReset').click();}).catch(()=>{});}
}
function begin(){
 document.dispatchEvent(new CustomEvent('counter-selection-start',{detail:'exemplar'}));finish(false);const video=$('#counterVideo');
 if(!video.srcObject||video.readyState<2){$('#counterCalibrationStatus').textContent='Nejdřív otevři funkční kameru.';return;}
 // Pause the displayed frame so both selections refer to exactly the same image.
 video.pause();const canvas=document.createElement('canvas'),cancel=document.createElement('button');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.className='counter-calibration-canvas';cancel.className='counter-calibration-cancel';cancel.type='button';cancel.textContent='Zrušit výběr';
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(video,0,0);const image=ctx.getImageData(0,0,canvas.width,canvas.height);
 selection={canvas,cancel,video,pixels:image.data,image,center:null};$('#counterVideo').parentElement.append(canvas,cancel);
 const instruction='Klepni do středu jednoho celého kusu.';$('#counterSweepHint').textContent=instruction;$('#counterCalibrationStatus').textContent=instruction;
 cancel.onclick=()=>{finish(true);render();};
 canvas.addEventListener('pointerdown',e=>{
  if(!selection)return;e.preventDefault();const s=selection,r=canvas.getBoundingClientRect(),scale=Math.min(r.width/canvas.width,r.height/canvas.height),ox=(r.width-canvas.width*scale)/2,oy=(r.height-canvas.height*scale)/2;
  const p={x:(e.clientX-r.left-ox)/scale,y:(e.clientY-r.top-oy)/scale};if(p.x<0||p.y<0||p.x>=canvas.width||p.y>=canvas.height)return;
  if(!s.center){s.center=p;ctx.putImageData(s.image,0,0);ctx.strokeStyle='#ffcb4b';ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.stroke();const text='Teď klepni na vnější okraj stejného kusu, bez kontaktů.';$('#counterSweepHint').textContent=text;$('#counterCalibrationStatus').textContent=text;return;}
  const radius=Math.hypot(p.x-s.center.x,p.y-s.center.y),profile=CounterInstances.calibrate(s.pixels,canvas.width,canvas.height,s.center.x,s.center.y,radius);
  if(!profile){$('#counterCalibrationStatus').textContent='Výběr je příliš malý nebo zasahuje mimo obraz. Zkus okraj znovu.';return;}
  state={method:'instances',profile};save();finish(true);render();
 });
}
document.addEventListener('counter-selection-start',e=>{if(e.detail!=='exemplar')finish(false);});
window.addEventListener('counter-camera-reset',()=>finish(false));
$('#counterCalibratePiece').onclick=begin;
$('#counterMethod').onchange=()=>{state.method=$('#counterMethod').value;save();render();if(state.method==='instances'&&!state.profile)begin();else if(!$('#counterSweepReset').disabled)$('#counterSweepReset').click();};
$('#counterSweepReset').addEventListener('click',e=>{if(state.method==='instances'&&!state.profile){e.preventDefault();e.stopImmediatePropagation();begin();}},{capture:true});
$('#counterClose').addEventListener('click',()=>finish(false));document.querySelectorAll('[data-counter-close]').forEach(n=>n.addEventListener('click',()=>finish(false)));
render();
})();
