/* Small motion image keeps camera geometry independent of expensive material segmentation. */
(function(root){'use strict';
class CounterInstanceSession {
 constructor(cv){this.cv=cv;this.presence=new CounterPresence();this.previous=null;this.last=null;this.region=null;this.initialized=false;}
 seedFocus(focus,width,height){
  if(!focus)return;
  if(!CounterCluster.valid(focus.points)||focus.width!==width||focus.height!==height||focus.pixels?.length!==width*height*4)throw Error('Invalid counting area reference');
  const cv=this.cv,rgba=cv.matFromArray(height,width,cv.CV_8UC4,focus.pixels),gray=new cv.Mat(),small=new cv.Mat(),scale=Math.min(1,320/Math.max(width,height));
  try{
   cv.cvtColor(rgba,gray,cv.COLOR_RGBA2GRAY);cv.resize(gray,small,new cv.Size(Math.round(width*scale),Math.round(height*scale)),0,0,cv.INTER_AREA);
   this.previous=small.clone();this.region=focus.points.map(p=>({x:p.x*width,y:p.y*height}));
  }finally{rgba.delete();gray.delete();small.delete();}
 }
 process(pixels,width,height,profile,time,focus=null){
  const cv=this.cv,g=CounterGeometry,scale=Math.min(1,320/Math.max(width,height));
  const rgba=cv.matFromArray(height,width,cv.CV_8UC4,pixels),gray=new cv.Mat(),small=new cv.Mat();
  try{
   cv.cvtColor(rgba,gray,cv.COLOR_RGBA2GRAY);cv.resize(gray,small,new cv.Size(Math.round(width*scale),Math.round(height*scale)),0,0,cv.INTER_AREA);
   if(!this.initialized){this.seedFocus(focus,width,height);this.initialized=true;}
   let forward=null;
   if(this.previous){
    const back=g.trackFrame(cv,this.previous,small,null,120);
    if(back){
     const candidate=g.invert(back),agreement=CounterCluster.motionAgreement(this.previous.data,small.data,small.cols,small.rows,candidate,this.presence.tracks.map(t=>({x:t.centerX*scale,y:t.centerY*scale,rx:t.width*scale/2,ry:t.height*scale/2})));
     if(agreement!==null&&agreement>=.8)forward=candidate;
    }
    if(!forward){
     // Featureless but unchanged image: safe identity, never assume identity during camera motion.
     let difference=0,n=0;const a=this.previous.data,b=small.data;
     for(let i=0;i<a.length;i+=17){difference+=Math.abs(a[i]-b[i]);n++;}
     if(difference/Math.max(1,n)<2)forward=[1,0,0,0,1,0,0,0,1];
    }
    if(!forward){
     if(this.region||this.presence.tracks.some(t=>t.confirmed))return {method:'calibrated-light-material',count:0,ambiguous:[],...this.last,aligned:false,components:[],candidates:[],motionUncertain:true};
     // Before anything is confirmed there is no remembered scene to protect.
     this.presence=new CounterPresence();
    }
   }
   const project=t=>{
    if(!forward)return {...t};
    const center=g.project({x:t.centerX*scale,y:t.centerY*scale},forward);
    const edgeX=g.project({x:(t.centerX+t.width/2)*scale,y:t.centerY*scale},forward);
    const edgeY=g.project({x:t.centerX*scale,y:(t.centerY+t.height/2)*scale},forward);
    return {...t,centerX:center.x/scale,centerY:center.y/scale,width:2*Math.hypot(edgeX.x-center.x,edgeX.y-center.y)/scale,height:2*Math.hypot(edgeY.x-center.x,edgeY.y-center.y)/scale};
   };
   const region=this.region?.map(p=>{if(!forward)return p;const q=g.project({x:p.x*scale,y:p.y*scale},forward);return {x:q.x/scale,y:q.y/scale};})||null;
   const result=CounterInstances.detect(cv,pixels,width,height,profile,region);
   const hits=region?result.components.filter(c=>CounterCluster.containsHit(c,region)):result.components;
   const boundaryCount=result.components.length-hits.length;
   const regionClipped=!!region?.some(p=>p.x<-.5||p.y<-.5||p.x>width+.5||p.y>height+.5);
   // Remember the surrounding table's chromaticity, not a guessed total.
   const chroma=(r,g,b)=>{const sum=Math.max(1,r+g+b);return [r/sum,g/sum];};
   const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
   for(const hit of hits){
    const red=[],green=[],radius=Math.max(hit.width,hit.height)*.8;
    for(let n=0;n<24;n++){
     const angle=n*Math.PI/12,x=Math.round(hit.centerX+Math.cos(angle)*radius),y=Math.round(hit.centerY+Math.sin(angle)*radius);
     if(x<0||y<0||x>=width||y>=height||result.components.some(c=>Math.hypot(c.centerX-x,c.centerY-y)<Math.max(c.width,c.height)*.6))continue;
     const i=(y*width+x)*4,[r,g]=chroma(pixels[i],pixels[i+1],pixels[i+2]);red.push(r);green.push(g);
    }
    if(red.length>=6)hit.backgroundChroma=[median(red),median(green)];
   }
   const evidence=t=>{
    const radius=Math.min(t.width,t.height)*.24;let good=0,background=0,total=0;
    for(let yy=-2;yy<=2;yy++)for(let xx=-2;xx<=2;xx++){
     const x=Math.round(t.centerX+xx*radius/2),y=Math.round(t.centerY+yy*radius/2);
     if(x<0||y<0||x>=width||y>=height)continue;
     const i=(y*width+x)*4,r=pixels[i],green=pixels[i+1],b=pixels[i+2];total++;
     if(.299*r+.587*green+.114*b>profile.minimumLight&&b/(r+1)>profile.blueRatioMin&&green/(r+1)>profile.greenRatioMin)good++;
     const color=chroma(r,green,b);
     if(t.backgroundChroma&&Math.hypot(color[0]-t.backgroundChroma[0],color[1]-t.backgroundChroma[1])<.025)background++;
    }
    // Absence of white alone is insufficient: a dark cap or hand may occlude it.
    if(!total)return null;
    if(good/total>=.15)return good/total;
    return background/total>=.65?0:null;
   };
   const tracked=this.presence.update(hits,time,{project,evidence,width,height,accept:t=>CounterCluster.containsHit(t,region)});
   this.previous?.delete();this.previous=small.clone();this.region=region;
   this.last={...result,...tracked,rawCount:hits.length,region,regionClipped,boundaryCount,scopeCut:result.ambiguous.some(a=>a.reason==='Selected area cuts object'),uncertain:tracked.uncertain||regionClipped||boundaryCount>0||result.ambiguous.length>0};return this.last;
  }finally{rgba.delete();gray.delete();small.delete();}
 }
}
root.CounterInstanceSession=CounterInstanceSession;
})(typeof self!=='undefined'?self:globalThis);
