const {test}=require('node:test'),assert=require('node:assert/strict'),engine=require('../counter-instances.js');
const ready=new Promise((resolve,reject)=>require('../vendor/opencv-4.13.0.js').then(cv=>resolve({cv}),reject));
test('exemplar validation rejects outside or malformed selections',()=>{
 const bytes=new Uint8ClampedArray(80*60*4).fill(230);
 assert.equal(engine.calibrate(bytes,80,60,2,2,10),null);
 assert.equal(engine.validate({version:1,radiusRatio:Infinity}),false);
 const p=engine.calibrate(bytes,80,60,30,30,10);assert(engine.validate(p));
});
test('material instances separate touching parts and reject broad glare, skin and tiny marks',async()=>{
 const {cv}=await ready,w=260,h=200;
 const scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(110,90,70,255));
 try{
  cv.rectangle(scene,new cv.Point(0,5),new cv.Point(20,190),new cv.Scalar(240,235,230,255),-1);
  cv.rectangle(scene,new cv.Point(175,110),new cv.Point(250,190),new cv.Scalar(220,170,145,255),-1);
  const centers=[[72,55],[96,55],[144,72],[80,130]];
  for(const [x,y] of centers)cv.circle(scene,new cv.Point(x,y),13,new cv.Scalar(242,244,238,255),-1);
  cv.circle(scene,new cv.Point(210,40),3,new cv.Scalar(255,255,255,255),-1);
  const pixels=new Uint8ClampedArray(scene.data),profile=engine.calibrate(pixels,w,h,144,72,13),r=engine.detect(cv,pixels,w,h,profile);
  assert.equal(r.count,4);
  for(const [x,y] of centers)assert.equal(r.components.filter(p=>Math.hypot(p.centerX-x,p.centerY-y)<8).length,1);
 }finally{scene.delete();}
});
test('empty image never becomes a piece and no requested total is accepted',async()=>{
 const {cv}=await ready,w=200,h=150,pixels=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)pixels.set([110,90,70,255],i*4);
 const profile={version:1,radiusRatio:.05,minimumLight:170,blueRatioMin:.8,greenRatioMin:.87,expectedCount:11};
 assert.equal(engine.detect(cv,pixels,w,h,profile).count,0);
});
test('a shadowed piece retains its identity with the bright exemplar',async()=>{
 const {cv}=await ready,w=200,h=150;
 const bright=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255)),dark=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(55,43,32,255));
 try{
  cv.circle(bright,new cv.Point(100,75),15,new cv.Scalar(242,244,238,255),-1);
  cv.circle(dark,new cv.Point(100,75),15,new cv.Scalar(132,140,126,255),-1);
  const profile=engine.calibrate(new Uint8ClampedArray(bright.data),w,h,100,75,15);
  const result=engine.detect(cv,new Uint8ClampedArray(dark.data),w,h,profile);
  assert.equal(result.count,1);assert(Math.hypot(result.components[0].centerX-100,result.components[0].centerY-75)<5);
 }finally{bright.delete();dark.delete();}
});
test('an object clipped by the frame is uncertain and is never silently counted',async()=>{
 const {cv}=await ready,w=200,h=150,scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255));
 try{
  cv.circle(scene,new cv.Point(100,75),15,new cv.Scalar(242,244,238,255),-1);
  const profile=engine.calibrate(new Uint8ClampedArray(scene.data),w,h,100,75,15);
  cv.circle(scene,new cv.Point(7,40),15,new cv.Scalar(242,244,238,255),-1);
  const result=engine.detect(cv,new Uint8ClampedArray(scene.data),w,h,profile);
  assert.equal(result.count,1);assert(result.ambiguous.some(x=>x.reason==='Object cut by frame boundary'));
 }finally{scene.delete();}
});
test('dense connected groups support 50, 84, 90, 168 and 180 distinct positions without a target input',async()=>{
 const {cv}=await ready;
 for(const [cols,rows] of [[10,5],[12,7],[10,9],[14,12],[15,12]]){
  const w=cols*24+80,h=rows*24+80,scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255)),centers=[];
  try{
   for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const c=[40+x*24,40+y*24];centers.push(c);cv.circle(scene,new cv.Point(...c),13,new cv.Scalar(242,244,238,255),-1);}
   const pixels=new Uint8ClampedArray(scene.data),profile=engine.calibrate(pixels,w,h,40,40,13),result=engine.detect(cv,pixels,w,h,profile);
   assert.equal(result.count,cols*rows,`${cols}x${rows}`);
   for(const [x,y] of centers)assert.equal(result.components.filter(p=>Math.hypot(p.centerX-x,p.centerY-y)<5).length,1);
   if(cols*rows>60)assert(result.components.some(c=>c.groupSize>60),'fixture really contains a large connected group');
  }finally{scene.delete();}
 }
});
test('allowing large groups does not turn a broad uncut reflection into many pieces',async()=>{
 const {cv}=await ready,w=500,h=400,scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255));
 try{
  cv.circle(scene,new cv.Point(60,70),13,new cv.Scalar(242,244,238,255),-1);
  const profile=engine.calibrate(new Uint8ClampedArray(scene.data),w,h,60,70,13);
  cv.rectangle(scene,new cv.Point(140,60),new cv.Point(460,340),new cv.Scalar(242,244,238,255),-1);
  const result=engine.detect(cv,new Uint8ClampedArray(scene.data),w,h,profile);
  assert.equal(result.count,1);assert(Math.hypot(result.components[0].centerX-60,result.components[0].centerY-70)<5);
 }finally{scene.delete();}
});
