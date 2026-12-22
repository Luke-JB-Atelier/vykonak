/* Experimental light-material instance detector. Local CV, not a semantic neural model.
   A selected exemplar defines material and scale. The expected total is never an input. */
(function(root){'use strict';
const median=values=>{values.sort((a,b)=>a-b);return values[Math.floor(values.length/2)]||0;};
function calibrate(pixels,width,height,x,y,radius){
 if(!Number.isFinite(radius)||radius<5||radius>Math.min(width,height)/5||x-radius<0||y-radius<0||x+radius>=width||y+radius>=height)return null;
 const lights=[],blue=[],green=[];
 for(let yy=Math.ceil(y-radius*.55);yy<=y+radius*.55;yy++)for(let xx=Math.ceil(x-radius*.55);xx<=x+radius*.55;xx++){
  if((xx-x)**2+(yy-y)**2>(radius*.55)**2)continue;
  const at=(yy*width+xx)*4,r=pixels[at],g=pixels[at+1],b=pixels[at+2];
  if(r<20)continue;lights.push(.299*r+.587*g+.114*b);blue.push(b/r);green.push(g/r);
 }
 if(lights.length<12)return null;
 return {version:1,radiusRatio:radius/Math.max(width,height),minimumLight:Math.max(25,median(lights)*.30),blueRatioMin:Math.max(.05,median(blue)-.20),greenRatioMin:Math.max(.05,median(green)-.13)};
}
function validate(p){
 return !!p&&p.version===1&&Number.isFinite(p.radiusRatio)&&p.radiusRatio>=.005&&p.radiusRatio<=.2&&
  ['minimumLight','blueRatioMin','greenRatioMin'].every(k=>Number.isFinite(p[k]))&&p.minimumLight>=20&&p.minimumLight<=240&&p.blueRatioMin>=0&&p.blueRatioMin<=3&&p.greenRatioMin>=0&&p.greenRatioMin<=3;
}
function detect(cv,pixels,width,height,profile,region=null){
 if(!validate(profile)||pixels.length!==width*height*4)throw Error('Valid light-piece exemplar is required');
 const radius=profile.radiusRatio*Math.max(width,height),referenceArea=Math.PI*radius*radius;
 const rgba=cv.matFromArray(height,width,cv.CV_8UC4,pixels),gray=new cv.Mat(),contrast=new cv.Mat(),binary=new cv.Mat(),small=new cv.Mat(),opened=new cv.Mat(),background=new cv.Mat();
 let scope=null,polygon=null;
 const material=cv.Mat.zeros(height,width,cv.CV_8UC1),filled=cv.Mat.zeros(height,width,cv.CV_8UC1),labels=new cv.Mat(),stats=new cv.Mat(),centroids=new cv.Mat(),hierarchy=new cv.Mat(),contours=new cv.MatVector();
 const backgroundScale=Math.min(1,Math.max(.25,3/radius));
 const localSize=Math.max(3,Math.min(101,Math.round(radius*2.8*backgroundScale)|1));
 const localKernel=cv.getStructuringElement(cv.MORPH_ELLIPSE,new cv.Size(localSize,localSize)),noiseKernel=cv.getStructuringElement(cv.MORPH_ELLIPSE,new cv.Size(3,3)),maxKernel=cv.Mat.ones(9,9,cv.CV_8UC1);
 try{
  cv.cvtColor(rgba,gray,cv.COLOR_RGBA2GRAY);
  // Scale-specific local contrast suppresses broad glare and the table's grain.
  cv.resize(gray,small,new cv.Size(Math.max(1,Math.round(width*backgroundScale)),Math.max(1,Math.round(height*backgroundScale))),0,0,cv.INTER_AREA);
  cv.morphologyEx(small,opened,cv.MORPH_OPEN,localKernel);
  cv.resize(opened,background,new cv.Size(width,height),0,0,cv.INTER_LINEAR);cv.subtract(gray,background,contrast);
  if(region){
   scope=cv.Mat.zeros(height,width,cv.CV_8UC1);
   polygon=cv.matFromArray(region.length,1,cv.CV_32SC2,region.flatMap(p=>[Math.round(p.x),Math.round(p.y)]));
   cv.fillConvexPoly(scope,polygon,new cv.Scalar(255));cv.bitwise_and(contrast,scope,contrast);
  }
  const contrastThreshold=cv.threshold(contrast,binary,0,255,cv.THRESH_BINARY|cv.THRESH_OTSU);
  const materialData=material.data,contrastData=contrast.data;
  for(let i=0;i<width*height;i++){
   const at=i*4,r=pixels[at],g=pixels[at+1],b=pixels[at+2],light=.299*r+.587*g+.114*b;
   materialData[i]=light>profile.minimumLight&&b/(r+1)>profile.blueRatioMin&&g/(r+1)>profile.greenRatioMin&&contrastData[i]>contrastThreshold?255:0;
  }
  cv.morphologyEx(material,material,cv.MORPH_OPEN,noiseKernel);
  cv.findContours(material,contours,hierarchy,cv.RETR_CCOMP,cv.CHAIN_APPROX_SIMPLE);
  // Filling every hole would erase the spaces enclosed by a dense group.
  // Fill individual bodies, but preserve inter-part gaps in large connected groups.
  const tree=hierarchy.data32S;
  for(let i=0;i<contours.size();i++)if(tree[i*4+3]<0)cv.drawContours(filled,contours,i,new cv.Scalar(255),-1);
  for(let i=0;i<contours.size();i++){
   const parent=tree[i*4+3];if(parent<0)continue;
   const hole=contours.get(i),outer=contours.get(parent);
   try{if(cv.contourArea(outer)>referenceArea*4&&cv.contourArea(hole)>referenceArea*.06)cv.drawContours(filled,contours,i,new cv.Scalar(0),-1);}
   finally{hole.delete();outer.delete();}
  }
  const count=cv.connectedComponentsWithStats(filled,labels,stats,centroids,8,cv.CV_32S),components=[],ambiguous=[];
  const labelData=labels.data32S,statData=stats.data32S;
  for(let label=1;label<count;label++){
   const s=label*stats.cols,x=statData[s],y=statData[s+1],w=statData[s+2],h=statData[s+3],area=statData[s+4];
   if(area<.55*referenceArea||area>width*height*.9||Math.max(w,h)/Math.max(1,Math.min(w,h))>4)continue;
   if(x===0||y===0||x+w>=width||y+h>=height){ambiguous.push({x,y,width:w,height:h,reason:'Object cut by frame boundary'});continue;}
   if(scope){
    const scopeData=scope.data;let cut=false;
    for(let yy=y;yy<y+h&&!cut;yy++)for(let xx=x;xx<x+w;xx++){
     const at=yy*width+xx;
     if(labelData[at]===label&&(!scopeData[at-1]||!scopeData[at+1]||!scopeData[at-width]||!scopeData[at+width])){cut=true;break;}
    }
    if(cut){ambiguous.push({x,y,width:w,height:h,reason:'Selected area cuts object'});continue;}
   }
   // Padding supplies real background at a component's cropped boundary.
   const region=cv.Mat.zeros(h+2,w+2,cv.CV_8UC1),distance=new cv.Mat(),maxima=new cv.Mat();
   try{
    const regionData=region.data;
    for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(labelData[(y+yy)*width+x+xx]===label)regionData[(yy+1)*(w+2)+xx+1]=255;
    cv.distanceTransform(region,distance,cv.DIST_L2,5);cv.dilate(distance,maxima,maxKernel);
    const distances=distance.data32F,maxValues=maxima.data32F,peaks=[];
    for(let yy=1;yy<=h;yy++)for(let xx=1;xx<=w;xx++){
     const at=yy*(w+2)+xx,score=distances[at];
     if(score>radius*.45&&score>=maxValues[at]-.01)peaks.push({x:xx,y:yy,score});
    }
    peaks.sort((a,b)=>b.score-a.score||a.y-b.y||a.x-b.x);const seeds=[];
    for(const peak of peaks){
     const conflict=seeds.some(other=>{
      if(Math.hypot(peak.x-other.x,peak.y-other.y)<radius*1.1)return true;
      const steps=Math.max(Math.abs(peak.x-other.x),Math.abs(peak.y-other.y),1);let neck=Infinity;
      for(let t=0;t<=steps;t++)neck=Math.min(neck,distances[Math.round(peak.y+(other.y-peak.y)*t/steps)*(w+2)+Math.round(peak.x+(other.x-peak.x)*t/steps)]);
      return neck>.65*Math.min(peak.score,other.score);
     });
     if(!conflict)seeds.push(peak);
    }
    if(!seeds.length||area/seeds.length<.45*referenceArea||area/seeds.length>2.2*referenceArea){ambiguous.push({x,y,width:w,height:h,reason:'Shape or size differs from exemplar'});continue;}
    for(const peak of seeds){
     const r=Math.sqrt(area/seeds.length/Math.PI);
     components.push({centerX:x+peak.x-1,centerY:y+peak.y-1,width:r*2,height:r*2,area:area/seeds.length,groupSize:seeds.length});
    }
   }finally{region.delete();distance.delete();maxima.delete();}
  }
  return {count:components.length,components,candidates:[],ambiguous,contrastThreshold,method:'calibrated-light-material',aligned:true,detected:components.length};
 }finally{scope?.delete();polygon?.delete();rgba.delete();gray.delete();contrast.delete();binary.delete();small.delete();opened.delete();background.delete();material.delete();filled.delete();labels.delete();stats.delete();centroids.delete();hierarchy.delete();contours.delete();localKernel.delete();noiseKernel.delete();maxKernel.delete();}
}
const api={calibrate,validate,detect};root.CounterInstances=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
