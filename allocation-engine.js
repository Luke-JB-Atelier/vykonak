(function (root, factory) {
  const engine = factory();
  if (typeof module === "object" && module.exports) module.exports = engine;
  else root.VykonakAllocation = engine;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Exact search is bounded to the small teams and up to three products used
  // on the shop floor. Larger/invalid inputs keep the application's fallback.
  const cache = new Map();
  const MAX_CACHE_ENTRIES = 24;
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const normalize = (value) => String(value || "").trim().toLocaleLowerCase("cs-CZ");
  const bitCount = (value) => {
    let count = 0;
    for (let bits = value; bits; bits &= bits - 1) count += 1;
    return count;
  };

  function prepare(input) {
    if (!input || !Array.isArray(input.people) || !Array.isArray(input.products)) return null;
    if (!input.people.length || input.people.length > 4) return null;
    const people = input.people.map((person) => ({
      target: person.target,
      minimum: person.minimum,
      keeper: Boolean(person.keeper),
      fixedProduct: normalize(person.fixedProduct)
    }));
    if (people.some((person) => !Number.isSafeInteger(person.target) || person.target < 0
      || !Number.isSafeInteger(person.minimum) || person.minimum < 1)) return null;
    if (input.products.some((product) => !Number.isSafeInteger(product.pieces) || product.pieces < 0)) return null;
    const products = input.products.filter((product) => product.pieces > 0)
      .map((product) => ({ name: String(product.name), pieces: product.pieces }));
    if (!products.length || products.length > 3) return null;
    // Ambiguous duplicate labels retain the existing allocation behavior.
    if (new Set(products.map((product) => normalize(product.name))).size !== products.length) return null;
    const total = sum(products.map((product) => product.pieces));
    if (!Number.isSafeInteger(total) || total !== sum(people.map((person) => person.target))) return null;
    for (const person of people) {
      person.productIndex = person.fixedProduct
        ? products.findIndex((product) => normalize(product.name) === person.fixedProduct)
        : -1;
      if (person.fixedProduct && person.productIndex < 0 && person.target > 0) return null;
    }
    return { people, products };
  }

  function supportPatterns(people, productCount) {
    const patterns = [];
    function visit(masks, singlePeople, rows) {
      const index = masks.length;
      if (index === people.length) {
        const coverage = masks.reduce((bits, mask) => bits | mask, 0);
        if (coverage === (1 << productCount) - 1) patterns.push({ masks: masks.slice(), singlePeople, rows });
        return;
      }
      const person = people[index];
      if (person.target === 0) {
        masks.push(0);
        visit(masks, singlePeople, rows);
        masks.pop();
        return;
      }
      for (let mask = 1; mask < (1 << productCount); mask += 1) {
        const count = bitCount(mask);
        if (count > (person.keeper ? 3 : 2) || count * person.minimum > person.target) continue;
        if (person.fixedProduct && mask !== (1 << person.productIndex)) continue;
        masks.push(mask);
        visit(masks, singlePeople + (count === 1 ? 1 : 0), rows + count);
        masks.pop();
      }
    }
    visit([], 0, 0);
    patterns.sort((a, b) => b.singlePeople - a.singlePeople || a.rows - b.rows);
    return patterns;
  }

  // A lower-bounded integer transportation problem for one support pattern.
  // Every occupied cell starts at that person's minimum. A small augmenting
  // path flow distributes the rest without changing any row/column total.
  function fillPattern(people, products, masks) {
    const n = people.length;
    const m = products.length;
    const rowRoom = people.map((person) => person.target);
    const columnRoom = products.map((product) => product.pieces);
    const matrix = people.map(() => Array(m).fill(0));
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < m; j += 1) {
        if (!(masks[i] & (1 << j))) continue;
        matrix[i][j] = people[i].minimum;
        rowRoom[i] -= people[i].minimum;
        columnRoom[j] -= people[i].minimum;
      }
    }
    if (rowRoom.some((value) => value < 0) || columnRoom.some((value) => value < 0)) return null;
    for (let j = 0; j < m; j += 1) {
      let available = 0;
      for (let i = 0; i < n; i += 1) if (masks[i] & (1 << j)) available += rowRoom[i];
      if (available < columnRoom[j]) return null;
    }

    const source = n + m;
    const sink = source + 1;
    const graph = Array.from({ length: sink + 1 }, () => []);
    function addEdge(from, to, capacity) {
      const forward = { to, reverse: graph[to].length, capacity, initial: capacity };
      const backward = { to: from, reverse: graph[from].length, capacity: 0, initial: 0 };
      graph[from].push(forward);
      graph[to].push(backward);
      return forward;
    }
    for (let i = 0; i < n; i += 1) addEdge(source, i, rowRoom[i]);
    for (let j = 0; j < m; j += 1) addEdge(n + j, sink, columnRoom[j]);
    const cells = [];
    const total = sum(rowRoom);
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < m; j += 1) {
        if (masks[i] & (1 << j)) cells.push({ i, j, edge: addEdge(i, n + j, total) });
      }
    }

    let sent = 0;
    while (sent < total) {
      const previous = Array(graph.length).fill(null);
      const queue = [source];
      previous[source] = { from: -1, index: -1 };
      for (let q = 0; q < queue.length && !previous[sink]; q += 1) {
        const from = queue[q];
        graph[from].forEach((edge, index) => {
          if (edge.capacity <= 0 || previous[edge.to]) return;
          previous[edge.to] = { from, index };
          queue.push(edge.to);
        });
      }
      if (!previous[sink]) return null;
      let amount = total - sent;
      for (let node = sink; node !== source; node = previous[node].from) {
        const step = previous[node];
        amount = Math.min(amount, graph[step.from][step.index].capacity);
      }
      for (let node = sink; node !== source; node = previous[node].from) {
        const step = previous[node];
        const edge = graph[step.from][step.index];
        edge.capacity -= amount;
        graph[node][edge.reverse].capacity += amount;
      }
      sent += amount;
    }
    cells.forEach(({ i, j, edge }) => { matrix[i][j] += edge.initial - edge.capacity; });
    return matrix;
  }

  function findBest(prepared) {
    const { people, products } = prepared;
    const candidates = [];
    const seen = new Set();
    let quality = null;
    for (const pattern of supportPatterns(people, products.length)) {
      if (quality && (pattern.singlePeople !== quality.singlePeople || pattern.rows !== quality.rows)) break;
      const matrix = fillPattern(people, products, pattern.masks);
      if (!matrix) continue;
      const signature = JSON.stringify(matrix);
      if (seen.has(signature)) continue;
      seen.add(signature);
      quality = { singlePeople: pattern.singlePeople, rows: pattern.rows };
      candidates.push(matrix);
    }
    return orderDiverseCandidates(candidates);
  }

  function orderDiverseCandidates(candidates) {
    const remaining = candidates.slice();
    const ordered = [];
    const seenSinglePeople = new Set();
    const seenSingleProducts = new Set();
    const seenAssignments = new Set();
    function features(matrix) {
      const singlePeople = [];
      const singleProducts = [];
      const assignments = [];
      matrix.forEach((row, person) => {
        const occupied = row.flatMap((pieces, product) => pieces > 0 ? [product] : []);
        if (occupied.length === 1) {
          singlePeople.push(person);
          singleProducts.push(`${person}:${occupied[0]}`);
        }
        occupied.forEach((product) => assignments.push(`${person}:${product}`));
      });
      return { singlePeople, singleProducts, assignments };
    }
    const options = remaining.map((matrix) => ({ matrix, ...features(matrix) }));
    while (options.length) {
      let best = 0;
      let bestScore = -1;
      options.forEach((option, index) => {
        const score = option.singlePeople.filter((person) => !seenSinglePeople.has(person)).length * 1000
          + option.singleProducts.filter((product) => !seenSingleProducts.has(product)).length * 100
          + option.assignments.filter((assignment) => !seenAssignments.has(assignment)).length;
        if (score > bestScore) { best = index; bestScore = score; }
      });
      const selected = options.splice(best, 1)[0];
      ordered.push(selected.matrix);
      selected.singlePeople.forEach((value) => seenSinglePeople.add(value));
      selected.singleProducts.forEach((value) => seenSingleProducts.add(value));
      selected.assignments.forEach((value) => seenAssignments.add(value));
    }
    return ordered;
  }

  function getCandidates(input) {
    const prepared = prepare(input);
    if (!prepared) return null;
    const key = JSON.stringify(prepared);
    let candidates = cache.get(key);
    if (!candidates) {
      candidates = findBest(prepared);
      if (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
      cache.set(key, candidates);
    }
    return { prepared, candidates };
  }

  function getVariantCount(input) {
    return getCandidates(input)?.candidates.length || 0;
  }

  function allocate(input, variant = 0) {
    const result = getCandidates(input);
    if (!result || !result.candidates.length) return null;
    const { prepared, candidates } = result;
    const requested = Number.isFinite(variant) ? Math.abs(Math.round(variant)) : 0;
    const matrix = candidates[requested % candidates.length];
    return matrix.map((row) => row.flatMap((pieces, index) => pieces > 0
      ? [{ product: prepared.products[index].name, pieces }]
      : []));
  }

  return { allocate, getVariantCount };
});
