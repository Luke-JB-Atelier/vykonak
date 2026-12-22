const {test}=require('node:test'),assert=require('node:assert/strict');
test('exemplar freezes one frame, maps two taps, persists numeric profile and selects the new worker mode',
 {skip:!process.env.COUNTER_BASE_URL,timeout:35000},async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch({headless:true,executablePath:process.env.EDGE_PATH});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage();const errors=[];page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   navigator.mediaDevices.enumerateDevices=async()=>[{deviceId:'qa-table',kind:'videoinput',label:'QA generated camera'}];
   navigator.mediaDevices.getUserMedia=async()=>{
    const c=document.createElement('canvas');c.width=400;c.height=300;const ctx=c.getContext('2d');
    const draw=()=>{ctx.fillStyle='#70553f';ctx.fillRect(0,0,400,300);ctx.fillStyle='#f6f7ee';ctx.beginPath();ctx.arc(140,100,20,0,Math.PI*2);ctx.fill();};draw();
    const stream=c.captureStream(10),timer=setInterval(draw,100),track=stream.getVideoTracks()[0],stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();};return stream;
   };
   window.Worker=class{postMessage(data){window.qaPosted=data;setTimeout(()=>this.onmessage?.({data:{method:'calibrated-light-material',aligned:true,count:2,components:[],candidates:[],ambiguous:[],width:data.width,height:data.height,...window.qaReply}}),15);}terminate(){}};
  });
  await page.goto(process.env.COUNTER_BASE_URL,{waitUntil:'networkidle'});
  await page.locator('#openPieceCounter').click();await page.waitForFunction(()=>!document.querySelector('#counterSweepReset').disabled);
  await page.locator('#counterOptions').evaluate(n=>n.open=true);
  await page.locator('#counterMethod').selectOption('instances');
  await page.waitForFunction(()=>document.querySelector('.counter-calibration-canvas')&&document.querySelector('#counterVideo').paused);
  const taps=await page.locator('.counter-calibration-canvas').evaluate(c=>{const r=c.getBoundingClientRect(),s=Math.min(r.width/c.width,r.height/c.height),ox=(r.width-c.width*s)/2,oy=(r.height-c.height*s)/2;return [{x:ox+140*s,y:oy+100*s},{x:ox+160*s,y:oy+100*s}];});
  await page.locator('.counter-calibration-canvas').click({position:taps[0]});
  assert.match(await page.locator('#counterCalibrationStatus').textContent(),/vnější okraj/);
  await page.locator('.counter-calibration-canvas').click({position:taps[1]});
  await page.waitForFunction(()=>window.qaPosted?.method==='instances'&&document.querySelector('#counterCount').textContent==='2');
  const profile=await page.evaluate(()=>JSON.parse(localStorage.getItem('vykonak-light-instances-v1')));
  assert.equal(profile.method,'instances');assert(Math.abs(profile.profile.radiusRatio-.05)<.005);assert(!JSON.stringify(profile).includes('pixels'));assert.equal(profile.profile.expectedCount,undefined);
  assert.match(await page.locator('#counterSweepHint').textContent(),/Rozpoznané viditelné/);
  assert.equal(await page.locator('.counter-calibration-canvas').count(),0);
  await page.evaluate(()=>window.qaReply={count:2,held:1,uncertain:true});
  await page.waitForFunction(()=>document.querySelector('#counterCount').textContent==='≈2');
  assert.match(await page.locator('#counterLiveBadge').textContent(),/Nejistý počet/);
  assert.match(await page.locator('#counterSweepHint').textContent(),/ověř jejich přítomnost/);
  await page.evaluate(()=>window.qaReply={count:2,aligned:false});
  await page.waitForFunction(()=>document.querySelector('#counterLiveBadge').textContent==='Poloha nejistá');
  assert.equal(await page.locator('#counterCount').textContent(),'≈2');
  await page.locator('#counterClose').click();await page.reload();assert.equal(await page.locator('#counterMethod').inputValue(),'instances');
  await page.locator('#openPieceCounter').click();await page.waitForFunction(()=>!document.querySelector('#counterSweepReset').disabled);
  await page.locator('#counterOptions').evaluate(n=>n.open=true);await page.locator('#counterCalibratePiece').click();
  await page.locator('.counter-calibration-cancel').click();assert.equal(await page.locator('.counter-calibration-canvas').count(),0);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('vykonak-light-instances-v1'))),profile);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
