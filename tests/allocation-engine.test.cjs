const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {allocator, createApplication, makeState, quality} = require('./allocation-helpers.cjs');

function verify(state, plan) {
  for (const assignment of plan.assignments) {
    assert.equal(assignment.assigned, assignment.target);
    assert.equal(assignment.lines.reduce((s, line) => s + line.pieces, 0), assignment.target);
    assert(assignment.lines.length <= (assignment.person.keeper ? 3 : 2));
    for (const line of assignment.lines) {
      assert(Number.isInteger(line.pieces));
      assert(line.pieces >= Math.max(1, Math.round(assignment.person.rate * state.settings.minRecordHours)));
      if (assignment.person.fixedProduct) assert.equal(line.product.toLowerCase(), assignment.person.fixedProduct.trim().toLowerCase());
    }
  }
  for (const product of state.products) {
    assert.equal(plan.assignments.flatMap(a => a.lines).filter(l => l.product === product.name).reduce((s, l) => s + l.pieces, 0), product.pieces);
  }
}

for (const fixture of [
  {name: 'three people, fewer rows', targets: [300,300,300], stocks: [225,600,75], keeper: -1, singles: 2, rows: 4},
  {name: 'three people, consolidate on keeper', targets: [300,300,300], stocks: [90,360,450], keeper: 0, singles: 2, rows: 5},
  {name: 'four people, consolidate on keeper', targets: [300,300,300,300], stocks: [120,360,720], keeper: 0, singles: 3, rows: 6},
  {name: 'original screenshot cannot have two singles', targets: [300,290,300], stocks: [273,336,281], keeper: 0, singles: 1, rows: 5},
  {name: 'one product', targets: [280,300,350,100], stocks: [1030], keeper: 0, singles: 4, rows: 4},
  {name: 'two products', targets: [300,300,300], stocks: [600,300], keeper: 0, singles: 3, rows: 3}
]) {
  test(fixture.name, () => {
    const state = makeState(fixture.targets, fixture.stocks, {keeper: fixture.keeper});
    const engine = createApplication(state);
    for (let variant = 0; variant < 3; variant++) {
      const plan = engine.calculatePlan(variant);
      verify(state, plan);
      assert.deepEqual(quality(plan.assignments.map(a => a.lines)), {singlePeople: fixture.singles, rows: fixture.rows});
    }
  });
}

test('respects a fixed product, mixed hours and a 100 pieces/hour worker', () => {
  const state = makeState([280,350,600], [280,350,600], {keeper: 0});
  state.people[0].fixedProduct = ' r ';
  state.people[1].hours = 7; state.people[1].rate = 50;
  state.people[2].rate = 100;
  verify(state, createApplication(state).calculatePlan(0));
});

test('flexible capacities retain calculated targets when exact allocation exists', () => {
  const state = makeState([300,280,350,300], [325,446,399], {keeper: 1, minimum: .25, fixed: false, labels: ['L','C','R']});
  state.people[2].hours = 7; state.people[2].rate = 50;
  const engine = createApplication(state);
  for (let variant = 0; variant < 3; variant++) verify(state, engine.calculatePlan(variant));
});

test('completion extras stay with the selected receiver after optimizing base targets', () => {
  const state = makeState([300,300,300], [225,600,85], {keeper: 0});
  const engine = createApplication(state);
  state.settings.boxCompletion = {pieces: 10, productId: '2', receiverId: '0', signature: engine.completionInputSignature()};
  const plan = engine.calculatePlan(0);
  assert.equal(plan.assignments[0].assigned, 310);
  assert.equal(plan.assignments[1].assigned, 300);
  assert.equal(plan.assignments[2].assigned, 300);
  for (const product of state.products) assert.equal(plan.assignments.flatMap(a => a.lines).filter(l => l.product === product.name).reduce((s,l) => s+l.pieces, 0), product.pieces);
});

test('returns independent cached arrays and cycles only equally good candidates', () => {
  const input = {people: [0,1,2].map(() => ({target: 300, minimum: 25, keeper: false})), products: [{name:'R',pieces:225},{name:'C',pieces:600},{name:'L',pieces:75}]};
  const original = allocator.allocate(input, 0);
  const snapshot = JSON.parse(JSON.stringify(original));
  original[0][0].pieces = -1;
  assert.deepEqual(allocator.allocate(input, 0), snapshot);
  const candidates = [0,1,2].map(v => allocator.allocate(input, v));
  assert(new Set(candidates.map(JSON.stringify)).size > 1);
  for (const lines of candidates) assert.deepEqual(quality(lines), {singlePeople: 2, rows: 4});
});

test('gracefully falls back outside the bounded domain or when practical minima are impossible', () => {
  const base = {people:[{target:3,minimum:2,keeper:true}],products:[{name:'R',pieces:1},{name:'C',pieces:2}]};
  assert.equal(allocator.allocate(base), null);
  assert.equal(allocator.allocate({...base,people:Array(5).fill(base.people[0])}), null);
  assert.equal(allocator.allocate({...base,products:[{name:'R',pieces:1},{name:' r ',pieces:2}]}), null);
  assert.equal(allocator.allocate({...base,people:[{target:3.5,minimum:1}]}), null);
  const state = makeState([300,300,300], [1,449,450], {keeper: 0});
  const plan = createApplication(state).calculatePlan(0);
  assert.equal(plan.assignments.reduce((s,a) => s+a.assigned,0),900);
  assert(plan.warnings.some(w => w.includes('malý řádek')));
});

test('handles a zero-target person and several keepers', () => {
  const lines = allocator.allocate({people:[{target:0,minimum:1},{target:300,minimum:25,keeper:true},{target:300,minimum:25,keeper:true}],products:[{name:'R',pieces:100},{name:'C',pieces:200},{name:'L',pieces:300}]});
  assert.deepEqual(lines[0], []);
  assert.equal(quality(lines).singlePeople,1);
});

test('screenshot offers Jana with C 290 and all feasible single-product people in the first three choices', () => {
  for (let keeper=-1;keeper<3;keeper++) {
    const state=makeState([300,290,300],[273,336,281],{keeper,minimum:.25});
    const engine=createApplication(state),first=engine.calculatePlan(0);
    assert(first.variantCount>3);
    const plans=Array.from({length:first.variantCount},(_,i)=>engine.calculatePlan(i));
    const signatures=new Set(plans.map(p=>JSON.stringify(p.assignments.map(a=>a.lines))));
    assert.equal(signatures.size,first.variantCount);
    const singlePeople=new Set();
    for (const plan of plans) {
      verify(state,plan);
      assert.deepEqual(quality(plan.assignments.map(a=>a.lines)),{singlePeople:1,rows:5});
      assert.equal(plan.variantCount,first.variantCount);
    }
    for (const plan of plans.slice(0,3)) plan.assignments.forEach((a,i)=>{if(a.lines.length===1)singlePeople.add(i);});
    assert.deepEqual([...singlePeople].sort(),[0,1,2]);
    assert(plans.some(p=>p.assignments[1].lines.length===1&&p.assignments[1].lines[0].product==='C'&&p.assignments[1].lines[0].pieces===290));
    assert(plans.some(p=>{
      const amounts=p.assignments.map(a=>Object.fromEntries(a.lines.map(l=>[l.product,l.pieces])));
      return amounts[0].R===273&&amounts[0].L===27&&amounts[1].C===290&&amounts[2].L===254&&amounts[2].C===46;
    }), 'the original 9.38 screenshot allocation must still be offered');
  }
});

test('calculate button visits every actual variant before wrapping and saved variants above three remain valid', () => {
  const state=makeState([300,290,300],[273,336,281],{keeper:0,minimum:.25});
  const engine=createApplication(state),first=engine.calculateNextPlan();
  assert.equal(first.variant,1);
  assert(first.variantCount>3);
  for(let i=1;i<first.variantCount;i++)assert.equal(engine.calculateNextPlan().variant,i+1);
  assert.equal(engine.calculateNextPlan().variant,1);
  const saved=engine.calculatePlan(3);
  saved.assignments.forEach(a=>{a.lineHours=engine.allocateLineHours(a);});
  state.calculation={version:1,signature:engine.getCalculationSignature(),plan:saved};
  assert(engine.hasCurrentCalculation());
  assert.equal(engine.getVariantLabel(4,first.variantCount),`Varianta 4 / ${first.variantCount}`);
  saved.variantCount=0;
  assert.equal(engine.hasCurrentCalculation(),false);
  delete saved.variantCount;saved.variant=3;
  assert(engine.hasCurrentCalculation());
  state.products[0].pieces++;
  assert.equal(engine.calculateNextPlan().variant,1);
});

test('exact optimizer agrees with independent enumeration of small integer allocations', () => {
  let seed = 939;
  const random = () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for (let sample=0;sample<80;sample++) {
    const n=sample%2+3,m=sample%3+1,targets=Array.from({length:n},()=>1+Math.floor(random()*3)),total=targets.reduce((a,b)=>a+b,0);
    const stocks=Array(m).fill(0);for(let p=0;p<total;p++)stocks[Math.floor(random()*m)]++;
    if(stocks.some(x=>x===0))continue;
    const minimum=sample%2+1,keeper=sample%(n+1)-1;
    let best=null;const matrix=targets.map(()=>Array(m).fill(0));
    function visitRow(i,leftovers) {
      if(i===n){if(leftovers.some(x=>x))return;
        const rows=matrix.map(r=>r.filter(x=>x>0));if(rows.some((r,j)=>r.length>(j===keeper?3:2)||r.some(x=>x<minimum)))return;
        const q={singlePeople:rows.filter(r=>r.length===1).length,rows:rows.reduce((s,r)=>s+r.length,0)};
        if(!best||q.singlePeople>best.singlePeople||q.singlePeople===best.singlePeople&&q.rows<best.rows)best=q;return;}
      function cells(j,need){if(j===m){if(!need)visitRow(i+1,leftovers.map((x,k)=>x-matrix[i][k]));return;}for(let x=0;x<=Math.min(need,leftovers[j]);x++){matrix[i][j]=x;cells(j+1,need-x);}}
      cells(0,targets[i]);
    }
    visitRow(0,stocks.slice());
    const lines=allocator.allocate({people:targets.map((target,i)=>({target,minimum,keeper:i===keeper})),products:stocks.map((pieces,i)=>({name:String(i),pieces}))});
    assert.deepEqual(lines?quality(lines):null,best);
  }
});

test('release loads optimizer before app and includes it in the offline cache', () => {
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
  const release=JSON.parse(fs.readFileSync(path.join(__dirname,'../release.json'),'utf8'));
  const optimizer=html.indexOf(`allocation-engine.js?v=${release.build}`),app=html.indexOf(`app.js?v=${release.build}`);
  assert(optimizer>=0&&app>optimizer);
  assert(html.includes(`v${release.version}`));
  assert(sw.includes(`./allocation-engine.js?v=${release.build}`));
});
