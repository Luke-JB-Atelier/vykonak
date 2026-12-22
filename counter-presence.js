/* Per-object evidence memory. Scores are not calibrated statistical probabilities. */
(function(root){'use strict';
class CounterPresence {
 constructor(){this.tracks=[];this.nextId=1;}
 update(hits,time,{project=c=>({...c}),evidence=()=>null,width=Infinity,height=Infinity,accept=()=>true}={}){
  for(const t of this.tracks){Object.assign(t,project(t));t.matched=false;}
  const pairs=[];
  for(let i=0;i<this.tracks.length;i++)for(let j=0;j<hits.length;j++){
   const t=this.tracks[i],h=hits[j],distance=Math.hypot(t.centerX-h.centerX,t.centerY-h.centerY);
   if(distance<Math.min(t.width,h.width)*.65)pairs.push({i,j,distance});
  }
  pairs.sort((a,b)=>a.distance-b.distance);const used=new Set();
  for(const {i,j} of pairs){const t=this.tracks[i];if(t.matched||used.has(j))continue;const h=hits[j];used.add(j);t.matched=true;
   for(const k of ['centerX','centerY','width','height'])t[k]+=(h[k]-t[k])*.65;
   t.seen++;t.lastSeen=time;t.absentSince=null;t.absentFrames=0;
  }
  for(let j=0;j<hits.length;j++)if(!used.has(j))this.tracks.push({...hits[j],label:this.nextId++,seen:1,firstSeen:time,lastSeen:time,matched:true,confirmed:false,absentSince:null,absentFrames:0});
  this.tracks=this.tracks.filter(t=>{
   if(!t.matched){
    if(!t.confirmed)return false;
    const e=evidence(t);
    if(e!==null&&e<.15){t.absentSince??=time;t.absentFrames++;}
    else {t.absentSince=null;t.absentFrames=0;}
    if(t.absentFrames>=3&&time-t.absentSince>=1200)return false;
   }
   return t.centerX>=0&&t.centerY>=0&&t.centerX<width&&t.centerY<height&&accept(t);
  });
  // A moved piece must not be added at its new location while its old,
  // visibly empty location is still inside the removal grace period.
  const resolvingRemoval=this.tracks.some(t=>t.confirmed&&!t.matched&&t.absentSince!==null);
  for(const t of this.tracks)if(!resolvingRemoval&&t.matched&&t.seen>=2&&time-t.firstSeen>=100)t.confirmed=true;
  const components=this.tracks.filter(t=>t.confirmed).map(t=>({...t,predicted:!t.matched,uncertain:!t.matched&&time-t.lastSeen>1500}));
  return {components,count:components.length,held:components.filter(t=>t.predicted).length,uncertain:components.some(t=>t.uncertain),pending:this.tracks.filter(t=>!t.confirmed).length};
 }
}
root.CounterPresence=CounterPresence;if(typeof module==='object'&&module.exports)module.exports=CounterPresence;
})(typeof self!=='undefined'?self:globalThis);
