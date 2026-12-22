const {test}=require('node:test'),assert=require('node:assert/strict');require('../counter-cluster.js');require('../counter-sweep.js');require('../counter-instances.js');require('../counter-presence.js');require('../counter-instance-session.js');
const ready=new Promise((resolve,reject)=>require('../vendor/opencv-4.13.0.js').then(cv=>resolve({cv}),reject));
test('session confirms individual objects, retains a short miss, then accepts removal',async()=>{
 const {cv}=await ready,w=320,h=240,scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255));let session;
 try{
  // Texture anchors belong to the table and stay put when a piece is removed.
  for(let y=10;y<h;y+=25)for(let x=10;x<w;x+=27)cv.circle(scene,new cv.Point(x,y),2,new cv.Scalar(70,50,35,255),-1);
  const empty=scene.clone();
  for(const [x,y] of [[85,80],[160,90],[235,165]])cv.circle(scene,new cv.Point(x,y),17,new cv.Scalar(242,244,238,255),-1);
  const pixels=new Uint8ClampedArray(scene.data),profile=CounterInstances.calibrate(pixels,w,h,85,80,17);session=new CounterInstanceSession(cv);
  assert.equal(session.process(pixels,w,h,profile,0).count,0);
  assert.equal(session.process(pixels,w,h,profile,250).count,3);
  const shadow=new Uint8ClampedArray(pixels);
  for(let y=60;y<=100;y++)for(let x=65;x<=105;x++)if(Math.hypot(x-85,y-80)<=17)shadow.set([45,46,44,255],(y*w+x)*4);
  let shadowResult;
  for(let time=500;time<=2500;time+=250)shadowResult=session.process(shadow,w,h,profile,time);
  assert.equal(shadowResult.aligned,true);assert.equal(shadowResult.rawCount,2);assert.equal(shadowResult.count,3);assert.equal(shadowResult.held,1);
  session.process(pixels,w,h,profile,2750);
  const without=new Uint8ClampedArray(pixels);
  for(let y=50;y<110;y++)for(let x=55;x<115;x++){const i=(y*w+x)*4;without.set(empty.data.subarray(i,i+4),i);}
  let r=session.process(without,w,h,profile,3000);assert.equal(r.aligned,true);assert.equal(r.count,3);assert.equal(r.held,1);
  for(let time=3250;time<=4750;time+=250)r=session.process(without,w,h,profile,time);
  assert.equal(r.count,2);assert.equal(r.held,0);empty.delete();
 }finally{session?.previous?.delete();scene.delete();}
});
test('chosen group follows camera motion and excludes another cap entering its old screen rectangle',async()=>{
 const {cv}=await ready,w=480,h=320,scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255));let session;const shifted=new cv.Mat(),matrix=cv.matFromArray(2,3,cv.CV_64F,[1,0,-70,0,1,0]);
 try{
  let seed=1234567;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<350;i++){const x=Math.floor(random()*w),y=Math.floor(random()*h),v=35+Math.floor(random()*65);cv.circle(scene,new cv.Point(x,y),1+Math.floor(random()*3),new cv.Scalar(v,v*.65,v*.4,255),-1);}
  for(const x of [150,230,330])cv.circle(scene,new cv.Point(x,110),17,new cv.Scalar(242,244,238,255),-1);
  const pixels=new Uint8ClampedArray(scene.data),profile=CounterInstances.calibrate(pixels,w,h,150,110,17),points=CounterCluster.rectangle({x:110,y:50},{x:280,y:200},w,h);
  session=new CounterInstanceSession(cv);session.process(pixels,w,h,profile,0,{pixels,points,width:w,height:h});
  assert.equal(session.process(pixels,w,h,profile,250).count,2);
  // A large abrupt jump must either align correctly or explicitly lose geometry.
  const probe=new CounterInstanceSession(cv);
  try{
   probe.process(pixels,w,h,profile,0,{pixels,points,width:w,height:h});probe.process(pixels,w,h,profile,250);
   cv.warpAffine(scene,shifted,matrix,new cv.Size(w,h),cv.INTER_LINEAR,cv.BORDER_CONSTANT,new cv.Scalar(100,80,60,255));
   const jump=probe.process(new Uint8ClampedArray(shifted.data),w,h,profile,500);
   if(jump.aligned)assert(Math.abs(jump.region[0].x-40)<3);else{assert.equal(jump.motionUncertain,true);assert.equal(jump.count,2);}
  }finally{probe.previous?.delete();}
  let r;
  for(let step=1;step<=5;step++){
   matrix.data64F[2]=-14*step;
   cv.warpAffine(scene,shifted,matrix,new cv.Size(w,h),cv.INTER_LINEAR,cv.BORDER_CONSTANT,new cv.Scalar(100,80,60,255));
   r=session.process(new Uint8ClampedArray(shifted.data),w,h,profile,250+step*250);
   assert.equal(r.aligned,true);
  }
  assert.equal(r.aligned,true);assert.equal(r.count,2);assert.equal(r.rawCount,2);assert(Math.abs(r.region[0].x-40)<3,JSON.stringify(r.region));
  assert(r.components.every(c=>c.centerX<210));assert.equal(r.regionClipped,false);
 }finally{session?.previous?.delete();scene.delete();shifted.delete();matrix.delete();}
});
test('selection cutting a body reports uncertainty and never silently accepts its visible fragment',async()=>{
 const {cv}=await ready,w=300,h=220,scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255));let session;
 try{
  cv.circle(scene,new cv.Point(100,100),22,new cv.Scalar(242,244,238,255),-1);
  const pixels=new Uint8ClampedArray(scene.data),profile=CounterInstances.calibrate(pixels,w,h,100,100,22),points=CounterCluster.rectangle({x:90,y:40},{x:180,y:170},w,h);
  session=new CounterInstanceSession(cv);const r=session.process(pixels,w,h,profile,0,{pixels,points,width:w,height:h});
  assert.equal(r.rawCount,0);assert.equal(r.scopeCut,true);assert.equal(r.uncertain,true);
 }finally{session?.previous?.delete();scene.delete();}
});
test('an unresolved shape prevents the target from appearing to be an exact completed count',async()=>{
 const {cv}=await ready,w=300,h=220,scene=new cv.Mat(h,w,cv.CV_8UC4,new cv.Scalar(100,80,60,255));let session;
 try{
  cv.circle(scene,new cv.Point(60,140),15,new cv.Scalar(242,244,238,255),-1);
  const profile=CounterInstances.calibrate(new Uint8ClampedArray(scene.data),w,h,60,140,15);
  cv.circle(scene,new cv.Point(200,100),45,new cv.Scalar(242,244,238,255),-1);cv.circle(scene,new cv.Point(200,100),35,new cv.Scalar(100,80,60,255),-1);
  const pixels=new Uint8ClampedArray(scene.data);session=new CounterInstanceSession(cv);session.process(pixels,w,h,profile,0);const r=session.process(pixels,w,h,profile,250);
  assert.equal(r.count,1);assert(r.ambiguous.length>0);assert.equal(r.uncertain,true);assert.match(CounterCluster.targetStatus(r.count,1,r.uncertain),/nejistý/);
 }finally{session?.previous?.delete();scene.delete();}
});
