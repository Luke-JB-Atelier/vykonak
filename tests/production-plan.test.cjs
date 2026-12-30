const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(require.resolve('../app.js'), 'utf8');
const functions = ['buildProductionPlanVariants','permute','buildProductionPlan','allocateProductionByStock'];
const code = functions.map(name => {
  const start = src.indexOf('  function '+name+'(');
  assert.ok(start >= 0);
  return src.slice(start,src.indexOf('\n  }',start)+4);
}).join('\n');
const plan = new Function(code+'\nreturn buildProductionPlanVariants;')();
test('735 pieces, 53 inherited on R: either C or L can be in the middle', () => {
  const stock = ['L','C','R'].map(name => ({name, boxes:0, remainder:name==='R'?53:0}));
  const variants = plan(735,stock,168);
  assert.deepEqual(variants.map(rows=>rows.map(row=>[row.name,row.pieces])), [
    [['R',283],['L',168],['C',284]],
    [['R',283],['C',168],['L',284]]
  ]);
});
for (const size of [168,180]) {
  test('Carry-in first, unfinished last, every variant, box '+size, () => {
    for (const inherited of [[40,0,0],[0,0,40],[0,0,0],[0,60,30],[1,2,3]]) {
      for (const boxes of [[0,0,0],[9,0,2]]) {
        const stock = inherited.map((remainder,i)=>({name:'LCR'[i],boxes:boxes[i],remainder}));
        const first = stock.find(s=>s.remainder);
        for (const capacity of [1,size-41,size-40,size-39,size,2*size,3*size,735,990,1200]) {
          const variants = plan(capacity,stock,size);
          assert.ok(variants.length);
          for (const rows of variants) {
            assert.equal(rows.reduce((n,r)=>n+r.pieces,0),capacity);
            if(first) assert.equal(rows[0].name,first.name);
            for(const row of rows.slice(0,-1)){
              const carry = stock.find(s=>s.name===row.name).remainder;
              assert.equal((carry+row.pieces)%size,0);
            }
            if (capacity===990 && boxes[0]===0 && inherited[0]===40) assert.equal(rows.length,3);
          }
        }
      }
    }
  });
  test('Single product can finish and start a box '+size,()=>{
    assert.deepEqual(plan(size,[{name:'L',boxes:0,remainder:40}],size),[[{name:'L',pieces:size}]]);
  });
}
