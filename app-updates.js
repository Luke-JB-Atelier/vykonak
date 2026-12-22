/* One installed app, staged updates; camera sessions are never silently interrupted. */
(()=>{'use strict';
if(!('serviceWorker' in navigator))return;
let registration=null,reloadPending=false,reloading=false,activating=false,hadController=!!navigator.serviceWorker.controller;
const notice=document.createElement('div');notice.className='app-update-notice';notice.hidden=true;notice.setAttribute('role','status');
notice.innerHTML='<span>Aktualizace je připravená. Použije se po zavření počítadla.</span><button type="button">Použít teď</button>';document.body.append(notice);
const busy=()=>!!document.querySelector('#counterVideo')?.srcObject||!!document.querySelector('.counter-calibration-canvas')||!!document.activeElement?.matches('input,textarea,select');
function apply(){
 if(reloading)return;
 const waiting=registration?.waiting;
 if(!waiting&&!reloadPending){notice.hidden=true;return;}
 if(busy()){notice.hidden=false;return;}
 notice.hidden=true;
 if(reloadPending){reloading=true;location.reload();return;}
 if(waiting&&!activating){activating=true;waiting.postMessage({type:'ACTIVATE_UPDATE'});}
}
async function check(){
 if(!registration||document.visibilityState==='hidden')return;
 try{await registration.update();}catch{}apply();
}
function watch(){
 const worker=registration.installing;if(!worker)return;
 worker.addEventListener('statechange',()=>{if(worker.state==='installed'){activating=false;apply();}});
}
navigator.serviceWorker.addEventListener('controllerchange',()=>{
 if(!hadController){hadController=true;return;}
 reloadPending=true;apply();
});
notice.querySelector('button').onclick=()=>{
 document.querySelector('.counter-calibration-cancel')?.click();
 document.querySelector('#counterClose')?.click();
 document.activeElement?.blur();queueMicrotask(apply);
};
window.addEventListener('counter-camera-reset',()=>queueMicrotask(apply));
document.addEventListener('focusout',()=>queueMicrotask(apply));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void check();});
window.addEventListener('focus',()=>void check());
const sheet=document.querySelector('#counterSheet');if(sheet)new MutationObserver(apply).observe(sheet,{attributes:true,attributeFilter:['hidden']});
async function start(){
 try{
  registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
  registration.addEventListener('updatefound',watch);watch();apply();await check();
 }catch{} // Offline startup keeps the already installed app.
}
window.VykonakUpdates={check};
if(document.readyState==='complete')void start();else window.addEventListener('load',start,{once:true});
setInterval(()=>void check(),60000);
})();
