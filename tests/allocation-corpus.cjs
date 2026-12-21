// Replay the saved 100,000-case audit, including its independently found optimum.
// Usage: node tests/allocation-corpus.cjs /path/to/vsechny_pripady.jsonl
const fs=require('node:fs');
const readline=require('node:readline');
const assert=require('node:assert/strict');
const {createApplication,quality}=require('./allocation-helpers.cjs');
if(!process.argv[2])throw Error('Provide the JSONL audit corpus path.');
const allVariants=process.argv.includes('--all-variants');
const everyArgument=process.argv.find(arg=>arg.startsWith('--every='));
const every=everyArgument?Number(everyArgument.split('=')[1]):1;
if(!Number.isSafeInteger(every)||every<1)throw Error('--every must be a positive integer.');
const state={settings:{},people:[],products:[]},engine=createApplication(state);
const stats={cases:0,variants:0,exactCases:0,fallbackCases:0,regressions:0};
let slowestMs=0;
(async()=>{
  for await(const line of readline.createInterface({input:fs.createReadStream(process.argv[2]),crlfDelay:Infinity})){
    const r=JSON.parse(line),c=r.input;
    if(r.id%every!==0)continue;
    state.settings={minRecordHours:c.minimum};
    state.people=c.targets.map((t,i)=>({id:String(i),name:'Osoba '+(i+1),rate:t/c.hours[i],hours:c.hours[i],fixedPieces:c.mode==='fixed'?t:0,fixedProduct:i===c.lock?c.labels[c.lockProduct]:'',keeper:i===c.keeper}));
    state.products=c.stocks.map((pieces,i)=>({id:String(i),name:c.labels[i],pieces}));
    const count=allVariants?engine.calculatePlan(0).variantCount:3;
    const signatures=new Set();
    for(let v=0;v<count;v++){
      const started=performance.now(),p=engine.calculatePlan(v);slowestMs=Math.max(slowestMs,performance.now()-started);
      const lines=p.assignments.map(a=>a.lines);
      signatures.add(JSON.stringify(lines));
      const matrix=lines.map(row=>c.labels.map(l=>row.filter(x=>x.product===l).reduce((s,x)=>s+x.pieces,0)));
      for(let j=0;j<c.stocks.length;j++)assert.equal(matrix.reduce((s,row)=>s+row[j],0),c.stocks[j],`stock case ${r.id}`);
      for(let i=0;i<c.targets.length;i++){
        assert.equal(matrix[i].reduce((s,x)=>s+x,0),p.assignments[i].assigned);
        if(c.mode==='fixed'||r.optimal)assert.equal(p.assignments[i].assigned,r.effectiveTargets[i]);
      }
      if(r.optimal){
        assert.deepEqual(quality(lines),{singlePeople:r.optimal.pure,rows:r.optimal.rows},`optimal quality case ${r.id} variant ${v}`);
        for(let i=0;i<lines.length;i++){
          assert(lines[i].length<=(i===c.keeper?3:2));
          assert(lines[i].every(x=>Number.isSafeInteger(x.pieces)&&x.pieces>=r.minimumPieces[i]));
          if(i===c.lock)assert(lines[i].every(x=>x.product===c.labels[c.lockProduct]));
        }
      } else assert.deepEqual(matrix,r.plans[v].matrix,`unchanged fallback case ${r.id}`);
      stats.variants++;
    }
    if(allVariants&&r.optimal)assert.equal(signatures.size,count,`unique variants case ${r.id}`);
    stats.cases++;stats[r.optimal?'exactCases':'fallbackCases']++;
    if(stats.cases%10000===0)console.log(JSON.stringify({...stats,slowestMs}));
  }
  console.log('PASS',JSON.stringify({...stats,slowestMs}));
})().catch(error=>{console.error(error);process.exitCode=1;});
