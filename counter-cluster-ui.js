/* Session-only group selection. The target never enters the detector's messages. */
(()=>{'use strict';
const $=s=>document.querySelector(s),targetKey='vykonak-counter-target-v1';
let focus=null,selection=null,target=null,last={count:0,uncertain:false};
try{const value=JSON.parse(localStorage.getItem(targetKey)||'null');if(Number.isInteger(value)&&value>0&&value<=100000)target=value;}catch{}
const panel=document.createElement('section');panel.className='counter-cluster-controls';panel.setAttribute('aria-label','Hromádka a cílový počet');
panel.innerHTML='<div class="counter-cluster-actions"><button id="counterSelectCluster" type="button">Vybrat hromádku</button><button id="counterClearCluster" type="button" hidden>Celý záběr</button></div><p id="counterClusterHint" role="status">Počítám celý záběr. Výběrem omezíš počítání na jednu hromádku.</p><div class="counter-target-row"><label for="counterTargetPreset">Cílový počet</label><select id="counterTargetPreset"><option value="0">Bez cíle</option><option value="84">84 · půl bedny</option><option value="168">168 · bedna</option><option value="90">90 · půl UL</option><option value="180">180 · UL</option><option value="custom">Vlastní počet</option></select><label id="counterTargetCustomLabel" hidden>Vlastní cíl<input id="counterTargetCustom" type="number" min="1" max="100000" step="1" inputmode="numeric" value="50"></label></div><p id="counterTargetProgress" role="status"></p><small>Cíl pouze porovnává počet, nic nedopočítává. Po přerovnání hromádky vyber oblast znovu. Zakryté kusy pod jinými kusy zatím nelze spolehlivě ověřit.</small>';
$('#counterSweepReset').after(panel);
function renderTarget(){
 $('#counterTargetProgress').textContent=CounterCluster.targetStatus(last.count,target,last.uncertain);
}
function saveTarget(){try{localStorage.setItem(targetKey,JSON.stringify(target));}catch{}renderTarget();}
function renderFocus(){
 $('#counterClearCluster').hidden=!focus;
 $('#counterClusterHint').textContent=focus?'Vybraná hromádka. Rámeček se pohybuje se stolem; ostatní díly ignoruji.':'Počítám celý záběr. Výběrem omezíš počítání na jednu hromádku.';
}
function finish(resume){
 if(!selection)return;const s=selection;selection=null;s.canvas.remove();s.cancel.remove();s.reference.width=s.reference.height=1;
 if(resume&&!$('#counterSheet').hidden&&s.video.srcObject)s.video.play().then(()=>{if(!$('#counterSweepReset').disabled)$('#counterSweepReset').click();}).catch(()=>{});
}
function clearFocus(){if(focus)focus.reference.width=focus.reference.height=1;focus=null;renderFocus();}
window.CounterClusterSettings={
 reference(width,height){
  if(!focus)return null;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(focus.reference,0,0,width,height);
  return {points:focus.points.map(p=>({...p})),pixels:ctx.getImageData(0,0,width,height).data,width,height};
 },
 updateCount(value){last=value;renderTarget();}
};
function begin(){
 if(window.CounterInstanceSettings?.get().method!=='instances'){ $('#counterClusterHint').textContent='Výběr hromádky je v režimu Světlé díly podle vzoru v Nastavení počítadla.';return;}
 const video=$('#counterVideo');if(!video.srcObject||video.readyState<2){$('#counterClusterHint').textContent='Nejdřív spusť kameru.';return;}
 document.dispatchEvent(new CustomEvent('counter-selection-start',{detail:'cluster'}));finish(false);video.pause();
 const reference=document.createElement('canvas');reference.width=video.videoWidth;reference.height=video.videoHeight;reference.getContext('2d').drawImage(video,0,0);
 const canvas=document.createElement('canvas'),cancel=document.createElement('button');canvas.width=reference.width;canvas.height=reference.height;canvas.className='counter-calibration-canvas counter-cluster-selection';cancel.className='counter-calibration-cancel';cancel.type='button';cancel.textContent='Zrušit výběr';
 const ctx=canvas.getContext('2d'),draw=(a,b)=>{ctx.drawImage(reference,0,0);if(a&&b){ctx.strokeStyle='#ffcb4b';ctx.lineWidth=Math.max(2,canvas.width/300);ctx.strokeRect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(a.x-b.x),Math.abs(a.y-b.y));}};draw();
 selection={canvas,cancel,reference,video,start:null,pointer:null};video.parentElement.append(canvas,cancel);
 $('#counterClusterHint').textContent='Táhni rámeček kolem celé hromádky. Nech kolem krajních kusů trochu místa.';
 const point=(e,clamp=false)=>{const r=canvas.getBoundingClientRect(),s=Math.min(r.width/canvas.width,r.height/canvas.height),ox=(r.width-canvas.width*s)/2,oy=(r.height-canvas.height*s)/2;let x=(e.clientX-r.left-ox)/s,y=(e.clientY-r.top-oy)/s;if(clamp){x=Math.max(0,Math.min(canvas.width,x));y=Math.max(0,Math.min(canvas.height,y));}return x>=0&&y>=0&&x<=canvas.width&&y<=canvas.height?{x,y}:null;};
 canvas.onpointerdown=e=>{if(!selection||selection.pointer!==null)return;const p=point(e);if(!p)return;e.preventDefault();selection.start=p;selection.pointer=e.pointerId;canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(selection?.pointer!==e.pointerId)return;e.preventDefault();draw(selection.start,point(e,true));};
 canvas.onpointerup=e=>{if(selection?.pointer!==e.pointerId)return;e.preventDefault();const p=point(e,true),points=CounterCluster.rectangle(selection.start,p,canvas.width,canvas.height);selection.pointer=null;
  if(!points){$('#counterClusterHint').textContent='Oblast je příliš malá. Táhni kolem celé hromádky.';draw();return;}
  clearFocus();const copy=document.createElement('canvas');copy.width=reference.width;copy.height=reference.height;copy.getContext('2d').drawImage(reference,0,0);focus={points,reference:copy};finish(true);renderFocus();
 };
 canvas.onpointercancel=()=>{if(selection){selection.pointer=null;selection.start=null;draw();}};
 cancel.onclick=()=>{finish(true);renderFocus();};
}
$('#counterSelectCluster').onclick=begin;
$('#counterClearCluster').onclick=()=>{finish(false);clearFocus();if(!$('#counterSweepReset').disabled)$('#counterSweepReset').click();};
$('#counterTargetPreset').value=target===null?'0':[84,168,90,180].includes(target)?String(target):'custom';
$('#counterTargetCustomLabel').hidden=$('#counterTargetPreset').value!=='custom';if(target!==null)$('#counterTargetCustom').value=String(target);
$('#counterTargetPreset').onchange=()=>{const v=$('#counterTargetPreset').value;$('#counterTargetCustomLabel').hidden=v!=='custom';target=v==='custom'?Number($('#counterTargetCustom').value):Number(v)||null;saveTarget();};
$('#counterTargetCustom').oninput=()=>{const v=Number($('#counterTargetCustom').value);target=Number.isInteger(v)&&v>0&&v<=100000?v:null;saveTarget();if(!target)$('#counterTargetProgress').textContent='Zadej celé číslo od 1 do 100 000.';};
window.addEventListener('counter-camera-reset',()=>{finish(false);clearFocus();});
document.addEventListener('counter-selection-start',e=>{if(e.detail!=='cluster')finish(false);});
$('#counterMethod').addEventListener('change',()=>{if(window.CounterInstanceSettings?.get().method!=='instances')clearFocus();});
renderFocus();renderTarget();
})();
