const fs = require('node:fs');
const path = require('node:path');
const allocator = require('../allocation-engine.js');

function createApplication(state) {
  const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
  // Use the application's actual functions without initializing its DOM/camera.
  const functions = source.match(/^  function \w+\([^\n]*\) \{[\s\S]*?^  }/gm).join('\n');
  const factory = new Function('state', 'window', `
    const CALC_VARIANT_COUNT = 3, PREFERRED_PRODUCT_ROWS = 2;
    let lastCalculationSignature = '', calculationVariant = 0;
    ${functions}
    return {calculatePlan, calculateNextPlan, getCalculationSignature, hasCurrentCalculation, getVariantLabel, allocateLineHours, completionInputSignature};
  `);
  return factory(state, {VykonakAllocation: allocator});
}

function makeState(targets, stocks, {keeper = -1, minimum = 0.5, labels = ['R', 'C', 'L'], fixed = true} = {}) {
  return {
    settings: {minRecordHours: minimum},
    people: targets.map((target, i) => ({id: String(i), name: `Osoba ${i + 1}`, rate: target / 6, hours: 6, fixedPieces: fixed ? target : 0, fixedProduct: '', keeper: i === keeper})),
    products: stocks.map((pieces, i) => ({id: String(i), name: labels[i], pieces}))
  };
}

function quality(lines) {
  return {singlePeople: lines.filter(row => row.length === 1).length, rows: lines.reduce((s, row) => s + row.length, 0)};
}

module.exports = {allocator, createApplication, makeState, quality};
