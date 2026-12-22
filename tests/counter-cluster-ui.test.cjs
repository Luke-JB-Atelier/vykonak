const {test}=require('node:test'),assert=require('node:assert/strict');
test('drag selects a session-only pile reference, target presets never enter detection and cancellation preserves scope',
 {skip:!process.env.COUNTER_BASE_URL,timeout:40000},async()=>{
 const {chromium}=require('playwright');const browser=await chromium.launch({headless:true,executablePath:process.env.EDGE_PATH});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   localStorage.setItem('vykonak-light-instances-v1',JSON.stringify({method:'instances',profile:{version:1,radiusRatio:.04,minimumLight:75,blueRatioMin:.78,greenRatioMin:.86}}));
   navigator.mediaDevices.enumerateDevices=async()=>[{deviceId:'qa-table',kind:'videoinput',label:'Generated pile'}];
   navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=400;c.height=300;const ctx=c.getContext('2d');const draw=()=>{ctx.fillStyle='#70553f';ctx.fillRect(0,0,400,300);ctx.fillStyle='#f6f7ee';for(const x of [120,250,330]){ctx.beginPath();ctx.arc(x,100,16,0,Math.PI*2);ctx.fill();}};draw();const stream=c.captureStream(10),timer=setInterval(draw,100),track=stream.getVideoTracks()[0],stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();};return stream;};
   window.qaReferences=[];window.qaWorkers=0;
   window.Worker=class{constructor(){window.qaWorkers++;}postMessage(data){window.qaPosted=data;if(data.focus){this.focus=data.focus;window.qaReferences.push(data.focus);}setTimeout(()=>this.onmessage?.({data:{method:'calibrated-light-material',aligned:true,count:this.focus?1:3,components:[],candidates:[],ambiguous:[],width:data.width,height:data.height}}),15);}terminate(){}};
  });
  await page.goto(process.env.COUNTER_BASE_URL,{waitUntil:'networkidle'});await page.locator('#openPieceCounter').click();await page.waitForFunction(()=>!document.querySelector('#counterSweepReset').disabled);
  await page.locator('#counterTargetPreset').selectOption('168');await page.locator('#counterSweepReset').click();await page.waitForFunction(()=>document.querySelector('#counterCount').textContent==='3');assert.match(await page.locator('#counterTargetProgress').textContent(),/zbývá 165/);
  await page.locator('#counterSelectCluster').click();const canvas=page.locator('.counter-cluster-selection');await canvas.scrollIntoViewIfNeeded();
  const points=await canvas.evaluate(c=>{const r=c.getBoundingClientRect(),s=Math.min(r.width/c.width,r.height/c.height),ox=(r.width-c.width*s)/2,oy=(r.height-c.height*s)/2;return [[60,40],[190,180]].map(([x,y])=>({x:r.left+ox+x*s,y:r.top+oy+y*s}));});
  await page.mouse.move(points[0].x,points[0].y);await page.mouse.down();await page.mouse.move(points[1].x,points[1].y,{steps:5});await page.mouse.up();
  await page.waitForFunction(()=>window.qaReferences.length&&document.querySelector('#counterCount').textContent==='1');
  const result=await page.evaluate(()=>({reference:window.qaReferences[0],workerCount:window.qaWorkers,message:window.qaPosted}));
  assert(Math.abs(result.reference.points[0].x-.15)<.01);assert(Math.abs(result.reference.points[2].y-.6)<.01);assert.equal(result.reference.width,400);assert.equal(result.reference.height,300);assert.equal(result.reference.pixels[0],112);assert.equal(result.reference.pixels[(40*400+60)*4],112);assert.equal(result.reference.pixels[(40*400+60)*4+1],85);assert(!('target' in result.message));assert(!('expectedCount' in result.message.profile));
  await page.locator('#counterTargetPreset').selectOption('custom');await page.locator('#counterTargetCustom').fill('50');assert.match(await page.locator('#counterTargetProgress').textContent(),/zbývá 49/);assert.equal(await page.evaluate(()=>window.qaWorkers),result.workerCount);
  await page.locator('#counterSelectCluster').click();await page.locator('.counter-calibration-cancel').click();await page.waitForFunction(()=>document.querySelector('#counterCount').textContent==='1');assert.equal(await page.locator('#counterClearCluster').isVisible(),true);
  await page.locator('#counterClearCluster').click();await page.waitForFunction(()=>document.querySelector('#counterCount').textContent==='3');assert.match(await page.locator('#counterTargetProgress').textContent(),/zbývá 47/);
  await page.locator('#counterClose').click();await page.reload();assert.equal(await page.locator('#counterTargetPreset').inputValue(),'custom');assert.equal(await page.locator('#counterTargetCustom').inputValue(),'50');assert.equal(await page.locator('#counterClearCluster').isVisible(),false);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
