'use strict';
(function () {
  const C = Clipping;
  let checks = 0;
  const assert = (condition, message) => { if (!condition) throw Error(message); checks++; };
  const seg = (x1, y1, x2, y2) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 } });
  const rect = C.parseRectangle('-5 -3 5 3');
  const polygon = C.parsePolygon('-6 -2\n-2 -4\n4 -3\n6 1\n2 4\n-4 3');
  function check(result, expected, message) {
    assert((result.kind === 'outside') === !expected, message + ' visibility');
    if (expected) {
      assert(Math.abs(result.lo - expected[0]) < 1e-8, message + ' lower endpoint');
      assert(Math.abs(result.hi - expected[1]) < 1e-8, message + ' upper endpoint');
    }
  }
  check(C.midpoint(seg(-9, 0, 9, 0), rect), [2 / 9, 7 / 9], 'rect horizontal');
  const tangent = C.midpoint(seg(-9, -1, 3, 11), rect);
  check(tangent, [1 / 3, 1 / 3], 'non-dyadic corner tangent');
  assert(tangent.kind === 'point', 'rect tangent type');
  check(C.midpoint(seg(-1, -3, 7, -3), rect), [0, .75], 'along rectangle side');
  assert(C.midpoint(seg(2, 1, 2, 1), rect).kind === 'point', 'inside zero length');
  assert(C.midpoint(seg(2, 4, 2, 4), rect).kind === 'outside', 'outside zero length');
  check(C.cyrusBeck(seg(-9, 0, 9, 0), polygon), [19 / 90, 29 / 36], 'hexagon horizontal');
  assert(C.cyrusBeck(seg(-7, 4, 7, 4), polygon).kind === 'point', 'polygon tangent');
  assert(C.cyrusBeck(seg(-8, 6, 8, 6), polygon).kind === 'outside', 'polygon outside');
  const clockwise = C.parsePolygon('5 3\n5 -3\n-5 -3\n-5 3');
  const collinear = C.parsePolygon('-5 -3\n0 -3\n5 -3\n5 3\n-5 3');
  check(C.cyrusBeck(seg(-9, 0, 9, 0), clockwise), [2 / 9, 7 / 9], 'clockwise');
  check(C.cyrusBeck(seg(-9, 0, 9, 0), collinear), [2 / 9, 7 / 9], 'collinear adjacent edges');

  for (const input of ['0 0\n4 0\n1 1\n4 4\n0 4', '0 0\n2 2\n0 2\n2 0', '0 0\n1 1\n2 2', '0 0\n4 0\n2 4\n0 0']) {
    let rejected = false;
    try { C.parsePolygon(input); } catch (_) { rejected = true; }
    assert(rejected, 'reject invalid polygon');
  }
  assert(C.parseRectangleFile('\uFEFF1\r\n-9 0 9 0\r\n-5 -3 5 3').segments.length === 1, 'parse UTF-8 BOM and CRLF');
  for (const input of ['2\n-9 0 9 0\n-5 -3 5 3', '1\n0 1 Infinity 1\n-5 -3 5 3', '0\n5 0 -5 3']) {
    let rejected = false;
    try { C.parseRectangleFile(input); } catch (_) { rejected = true; }
    assert(rejected, 'reject malformed TXT');
  }

  // Независимый эталон для прямоугольника: допустимый диапазон t по x пересекается с диапазоном по y.
  function oracle({ a, b }) {
    let lo = 0, hi = 1;
    for (const [axis, min, max] of [['x', -5, 5], ['y', -3, 3]]) {
      const d = b[axis] - a[axis];
      if (d === 0) {
        if (a[axis] < min || a[axis] > max) return null;
      } else {
        const q = (min - a[axis]) / d, r = (max - a[axis]) / d;
        lo = Math.max(lo, Math.min(q, r));
        hi = Math.min(hi, Math.max(q, r));
      }
    }
    return lo <= hi ? [lo, hi] : null;
  }
  const transform = ({ x, y }) => ({ x: 2 * x - y, y: x + 2 * y });
  const rotated = C.parsePolygon('-7 -11\n13 -1\n7 11\n-13 1');
  let seed = 1264;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % 23 - 11; };
  for (let i = 0; i < 2500; i++) {
    const s = seg(rand(), rand(), rand(), rand()), expected = oracle(s);
    check(C.midpoint(s, rect), expected, 'random midpoint');
    check(C.cyrusBeck({ a: transform(s.a), b: transform(s.b) }, rotated), expected, 'random rotated rectangle');
  }
  return { checks, comparisons: 5000 };
})();
