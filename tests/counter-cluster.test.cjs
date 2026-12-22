const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../counter-cluster.js');
test('selection clamps to the source image, normalizes reverse drags and rejects tiny or malformed areas',()=>{
 const p=C.rectangle({x:180,y:140},{x:20,y:10},200,160);assert(C.valid(p));assert(C.contains({x:.5,y:.5},p));assert(!C.contains({x:.99,y:.99},p));assert(C.contains({x:.1,y:.1},p));
 assert.equal(C.rectangle({x:10,y:10},{x:15,y:15},200,160),null);assert.equal(C.valid([{x:NaN,y:0}]),false);
 assert.equal(C.valid([{x:0,y:0},{x:1,y:1},{x:0,y:1},{x:1,y:0}]),false);
});
test('an outside piece or a piece cut by the selection cannot enter the chosen group',()=>{
 const p=[{x:20,y:20},{x:180,y:20},{x:180,y:140},{x:20,y:140}],h=(x,y)=>({centerX:x,centerY:y,width:30,height:30});
 assert(C.containsHit(h(80,80),p));assert(!C.containsHit(h(185,80),p));assert(!C.containsHit(h(170,80),p));
});
test('all standard targets and arbitrary totals only report a difference; uncertainty never announces completion',()=>{
 for(const target of [84,168,90,180,50]){assert.match(C.targetStatus(11,target),new RegExp(`zbývá ${target-11} ks`));assert.match(C.targetStatus(target,target,true),/nejistý/);assert.match(C.targetStatus(target,target),/ověř značky/);}
 assert.match(C.targetStatus(55,50),/navíc 5/);assert.equal(C.targetStatus(11,null),'Bez cílového počtu');
});
