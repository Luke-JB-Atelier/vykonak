/* Counting scope and target arithmetic, independent of image recognition. */
(function(root){'use strict';
function contains(point,polygon){
 if(!polygon)return true;
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j],cross=(point.x-a.x)*(b.y-a.y)-(point.y-a.y)*(b.x-a.x);
  if(Math.abs(cross)<1e-7&&point.x>=Math.min(a.x,b.x)-1e-7&&point.x<=Math.max(a.x,b.x)+1e-7&&point.y>=Math.min(a.y,b.y)-1e-7&&point.y<=Math.max(a.y,b.y)+1e-7)return true;
  if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
function containsHit(hit,polygon){
 if(!polygon)return true;
 const {centerX:x,centerY:y,width:w,height:h}=hit;
 return [{x,y},{x:x-w/2,y},{x:x+w/2,y},{x,y:y-h/2},{x,y:y+h/2}].every(p=>contains(p,polygon));
}
function rectangle(a,b,width,height){
 if(![a.x,a.y,b.x,b.y,width,height].every(Number.isFinite)||width<=0||height<=0)return null;
 const x0=Math.max(0,Math.min(width,Math.min(a.x,b.x))),x1=Math.max(0,Math.min(width,Math.max(a.x,b.x)));
 const y0=Math.max(0,Math.min(height,Math.min(a.y,b.y))),y1=Math.max(0,Math.min(height,Math.max(a.y,b.y)));
 if(x1-x0<20||y1-y0<20)return null;
 const points=[{x:x0/width,y:y0/height},{x:x1/width,y:y0/height},{x:x1/width,y:y1/height},{x:x0/width,y:y1/height}];
 return valid(points)?points:null;
}
function valid(p){
 if(!Array.isArray(p)||p.length!==4||!p.every(q=>q&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=0&&q.x<=1&&q.y>=0&&q.y<=1))return false;
 let sum=0;for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];sum+=a.x*b.y-b.x*a.y;}
 // Only axis-aligned selection rectangles are accepted from the UI; motion is handled separately.
 return Math.abs(sum)>.001&&p[0].x===p[3].x&&p[1].x===p[2].x&&p[0].y===p[1].y&&p[2].y===p[3].y&&p[0].x<p[1].x&&p[0].y<p[3].y;
}
function motionAgreement(previous,current,width,height,m,exclude=[]){
 const ignore=new Uint8Array(width*height);
 for(const c of exclude){
  const rx=c.rx*1.15,ry=c.ry*1.15;if(!(rx>0&&ry>0))continue;
  for(let y=Math.max(0,Math.floor(c.y-ry));y<Math.min(height,Math.ceil(c.y+ry));y++)for(let x=Math.max(0,Math.floor(c.x-rx));x<Math.min(width,Math.ceil(c.x+rx));x++)if(((x-c.x)/rx)**2+((y-c.y)/ry)**2<1)ignore[y*width+x]=1;
 }
 let n=0,sx=0,sy=0,sxx=0,syy=0,sxy=0,possible=0;
 for(let y=2;y<height-2;y+=3)for(let x=2;x<width-2;x+=3){
  if(ignore[y*width+x])continue;
  possible++;const d=m[6]*x+m[7]*y+m[8];if(!Number.isFinite(d)||Math.abs(d)<1e-8)continue;
  const xx=(m[0]*x+m[1]*y+m[2])/d,yy=(m[3]*x+m[4]*y+m[5])/d;
  if(xx<0||yy<0||xx>=width-1||yy>=height-1)continue;
  const ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy,at=iy*width+ix;
  const a=previous[y*width+x],b=(1-fy)*((1-fx)*current[at]+fx*current[at+1])+fy*((1-fx)*current[at+width]+fx*current[at+width+1]);
  n++;sx+=a;sy+=b;sxx+=a*a;syy+=b*b;sxy+=a*b;
 }
 const vx=n*sxx-sx*sx,vy=n*syy-sy*sy;
 return n>30&&n/possible>.45&&vx>1&&vy>1?(n*sxy-sx*sy)/Math.sqrt(vx*vy):null;
}
function targetStatus(count,target,uncertain=false){
 if(!Number.isInteger(target)||target<1||target>100000)return 'Bez cílového počtu';
 const difference=target-count;
 if(uncertain)return `Cíl ${target} ks · počet je nejistý, zbývající množství zatím neověřené`;
 return difference>0?`Cíl ${target} ks · zbývá ${difference} ks`:difference<0?`Cíl ${target} ks · navíc ${-difference} ks`:`Cíl ${target} ks · počet odpovídá cíli — ověř značky`;
}
const api={contains,containsHit,rectangle,valid,targetStatus,motionAgreement};root.CounterCluster=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
