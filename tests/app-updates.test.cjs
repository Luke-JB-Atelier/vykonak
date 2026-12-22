const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const {build:BUILD,version:VERSION}=JSON.parse(fs.readFileSync(path.join(root,'release.json'))),NEXT=BUILD+1,NEXT_VERSION=`${Math.floor(NEXT/100)}.${String(NEXT%100).padStart(2,'0')}`;
function files(dir){const out=new Map();for(const name of fs.readdirSync(dir)){const p=path.join(dir,name);if(fs.statSync(p).isFile())out.set(name,fs.readFileSync(p));}const vendor=path.join(dir,'vendor');if(fs.existsSync(vendor))for(const name of fs.readdirSync(vendor))out.set('vendor/'+name,fs.readFileSync(path.join(vendor,name)));return out;}
async function server(initial){const state={files:initial,broken:null,failures:0};const app=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),name=url.pathname.replace(/^\/vykonak\//,'')||'index.html';if(state.broken===name){state.failures++;state.onFailure?.();res.writeHead(503,{'Cache-Control':'no-store'});res.end('intentionally unavailable');return;}const body=name.split('/').some(part=>part.startsWith('.'))?null:state.files.get(name);if(!body){res.writeHead(404);res.end();return;}const type=name.endsWith('.js')?'text/javascript':name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':name.endsWith('.webmanifest')?'application/manifest+json':'application/octet-stream';res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Service-Worker-Allowed':'/vykonak/'});res.end(body);});await new Promise(r=>app.listen(0,'127.0.0.1',r));return {state,base:`http://127.0.0.1:${app.address().port}/vykonak/`,close:()=>new Promise(r=>app.close(r))};}
function rollbackFiles(){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vykonak-rollback-'));const result=spawnSync('python',[path.join(root,'scripts/prepare-release.py'),'--build',String(NEXT),'--restore-ref','db23cf3','--output-dir',dir],{cwd:root,encoding:'utf8'});assert.equal(result.status,0,result.stderr);const out=files(dir);assert(!out.get('sw.js').toString().includes('.gitattributes'));assert(!out.get('index.html').toString().includes('counter-cluster-ui'));assert(out.get('index.html').toString().includes('v'+NEXT_VERSION));assert(!out.get('app.js').toString().includes('navigator.serviceWorker'));assert.equal(JSON.parse(out.get('manifest.webmanifest')).start_url,'./index.html?v=938');return out;}
async function boot(page,base){await page.goto(base+'index.html?v=920');await page.waitForFunction(()=>navigator.serviceWorker.controller);await page.waitForFunction(()=>!!window.VykonakUpdates);}
test('installed app defers update during camera use, applies an older app as a newer release, preserves data and starts offline',
 {skip:!process.env.EDGE_PATH,timeout:60000},async()=>{
 const {chromium}=require('playwright'),app=await server(files(root)),browser=await chromium.launch({headless:true,executablePath:process.env.EDGE_PATH});
 try{
  const context=await browser.newContext(),page=await context.newPage();page.setDefaultTimeout(15000);
  await page.addInitScript(()=>{
   navigator.mediaDevices.enumerateDevices=async()=>[];
   navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=320;c.height=240;const ctx=c.getContext('2d');const draw=()=>{ctx.fillStyle='#70553f';ctx.fillRect(0,0,320,240);};draw();const stream=c.captureStream(10),timer=setInterval(draw,100),track=stream.getVideoTracks()[0],stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();};return stream;};
  });
  await boot(page,app.base);assert.equal(await page.locator('.app-version').textContent(),'v'+VERSION);
  await page.evaluate(()=>{localStorage.setItem('vykonak-update-qa','preserved');localStorage.setItem('vykonak-light-instances-v1','profile-must-survive');});
  await page.locator('#openPieceCounter').click();await page.waitForFunction(()=>!!document.querySelector('#counterVideo').srcObject);
  app.state.files=rollbackFiles();await page.evaluate(()=>VykonakUpdates.check());
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);assert.equal(await page.locator('.app-version').textContent(),'v'+VERSION);await page.locator('.app-update-notice').waitFor({state:'visible'});
  await page.locator('#counterClose').click();await page.waitForFunction(version=>document.querySelector('.app-version')?.textContent==='v'+version,NEXT_VERSION);assert.equal(await page.locator('#counterSelectCluster').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('vykonak-update-qa')),'preserved');assert.equal(await page.evaluate(()=>localStorage.getItem('vykonak-light-instances-v1')),'profile-must-survive');
  assert.deepEqual((await page.evaluate(()=>caches.keys())).filter(n=>n.startsWith('vykonak-kalkulator-')).sort(),[`vykonak-kalkulator-v${BUILD}`,`vykonak-kalkulator-v${NEXT}`]);
  await context.setOffline(true);await page.reload();assert.equal(await page.locator('.app-version').textContent(),'v'+NEXT_VERSION);
  const result=await page.evaluate(build=>new Promise((resolve,reject)=>{const w=new Worker('counter-worker.js?v='+build),timeout=setTimeout(()=>{w.terminate();reject(Error('offline worker timeout'));},15000);w.onmessage=e=>{clearTimeout(timeout);w.terminate();resolve(e.data);};w.onerror=e=>{clearTimeout(timeout);w.terminate();reject(Error(e.message));};w.postMessage({pixels:new Uint8ClampedArray(200*150*4),width:200,height:150,time:0});}),NEXT);assert.equal(result.error,undefined);assert.equal(result.count,0);
 }finally{await browser.close();await app.close();}
});
test('incomplete deployment cannot replace a working offline build',
 {skip:!process.env.EDGE_PATH,timeout:45000},async()=>{
 const {chromium}=require('playwright'),app=await server(files(root)),browser=await chromium.launch({headless:true,executablePath:process.env.EDGE_PATH});
 try{
  const context=await browser.newContext(),page=await context.newPage();await boot(page,app.base);app.state.files=rollbackFiles();app.state.broken='app.js';const failure=new Promise(resolve=>app.state.onFailure=resolve);await page.evaluate(()=>VykonakUpdates.check());await failure;
  await page.waitForFunction(async build=>{const r=await navigator.serviceWorker.getRegistration();return !r.installing&&!r.waiting&&!(await caches.keys()).includes('vykonak-kalkulator-v'+build);},NEXT);assert(app.state.failures>0);
  assert.equal(await page.locator('.app-version').textContent(),'v'+VERSION);await context.setOffline(true);await page.reload();assert.equal(await page.locator('.app-version').textContent(),'v'+VERSION);
 }finally{await browser.close();await app.close();}
});
test('release preparation rejects a build number that could reuse an old cache',()=>{
 const dir=path.join(os.tmpdir(),'vykonak-invalid-release-'+Date.now());const result=spawnSync('python',[path.join(root,'scripts/prepare-release.py'),'--build',String(BUILD),'--output-dir',dir],{cwd:root,encoding:'utf8'});assert.notEqual(result.status,0);assert.match(result.stderr,/must exceed/);assert.equal(fs.existsSync(dir),false);
});
