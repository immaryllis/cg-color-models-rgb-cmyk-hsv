'use strict';

const $ = id => document.getElementById(id);
const WIDTH = 870, HEIGHT = 480;
const NS = 'http://www.w3.org/2000/svg';
const colors = { window: '#5b43a7', original: '#ab5933', visible: '#007e71' };
const examples = {
  rectangle: { shape: '-5 -3 5 3', segments: '-9 0 9 0\n-3 -2 3 2\n-8 0 -2 6\n-8 4 8 4\n-1 -3 7 -3\n2 1 2 1' },
  polygon: { shape: '-6 -2\n-2 -4\n4 -3\n6 1\n2 4\n-4 3', segments: '-9 0 9 0\n-3 -2 3 2\n-7 4 7 4\n-8 6 8 6\n-8 -3 0 -3\n3 1 3 1' },
};
const names = { rectangle: 'Средняя точка', polygon: 'Кирус — Бек' };
const kinds = { outside: 'Невидим', inside: 'Виден целиком', partial: 'Отсечён частично', point: 'Видна точка' };
const scenes = {};
let scene = null, selected = null, drag = null;
let view = { x: 0, y: 0, scale: 35 };

const format = value => Number.isFinite(value) ? Number(value.toFixed(6)).toString().replace('.', ',') : '—';
const point = ({ x, y }) => '(' + format(x) + '; ' + format(y) + ')';
const segmentText = ({ a, b }) => point(a) + ' — ' + point(b);

function element(tag, attrs, parent, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

function rectangleVertices({ xmin, ymin, xmax, ymax }) {
  return [{ x: xmin, y: ymin }, { x: xmax, y: ymin }, { x: xmax, y: ymax }, { x: xmin, y: ymax }];
}

function stepSize(scale) {
  const target = 56 / scale, ten = 10 ** Math.floor(Math.log10(target));
  return [1, 2, 5, 10].find(n => n >= target / ten) * ten;
}

function draw() {
  const plot = $('plot'), fragment = document.createDocumentFragment();
  const X = x => WIDTH / 2 + (x - view.x) * view.scale;
  const Y = y => HEIGHT / 2 - (y - view.y) * view.scale;
  const xLeft = view.x - WIDTH / (2 * view.scale), xRight = view.x + WIDTH / (2 * view.scale);
  const yLow = view.y - HEIGHT / (2 * view.scale), yHigh = view.y + HEIGHT / (2 * view.scale);
  const spacing = stepSize(view.scale);
  const axisX = X(0), axisY = Y(0);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const line = (a, b, attrs = {}, parent = fragment) =>
    element('line', { x1: X(a.x), y1: Y(a.y), x2: X(b.x), y2: Y(b.y), ...attrs }, parent);
  const labels = element('g', { fill: '#414b64', 'font-size': 13, 'font-family': 'system-ui,sans-serif' }, fragment);
  const grid = element('g', { stroke: '#e2e5f0', 'stroke-width': 1 }, fragment);
  const marks = [];
  for (let i = Math.ceil(xLeft / spacing); i <= Math.floor(xRight / spacing); i++) {
    const x = i * spacing;
    line({ x, y: yLow }, { x, y: yHigh }, {}, grid);
    marks.push([clamp(X(x) + 4, 3, WIDTH - 49), clamp(axisY + 17, 16, HEIGHT - 7), x]);
  }
  for (let i = Math.ceil(yLow / spacing); i <= Math.floor(yHigh / spacing); i++) {
    const y = i * spacing;
    line({ x: xLeft, y }, { x: xRight, y }, {}, grid);
    if (i) marks.push([clamp(axisX + 8, 5, WIDTH - 55), clamp(Y(y) - 4, 13, HEIGHT - 7), y]);
  }
  if (scene) {
    const vertices = scene.mode === 'rectangle' ? rectangleVertices(scene.shape) : scene.shape.vertices;
    element('polygon', {
      points: vertices.map(p => X(p.x) + ',' + Y(p.y)).join(' '),
      fill: '#ede8ff', 'fill-opacity': .64, stroke: colors.window, 'stroke-width': 2.5,
    }, fragment);
  }
  const axis = { stroke: '#68718a', 'stroke-width': 1.4 };
  if (yLow <= 0 && yHigh >= 0) line({ x: xLeft, y: 0 }, { x: xRight, y: 0 }, axis);
  if (xLeft <= 0 && xRight >= 0) line({ x: 0, y: yLow }, { x: 0, y: yHigh }, axis);
  if (scene) {
    scene.segments.forEach((s, i) => {
      const active = selected === i, mark = { stroke: colors.original, 'stroke-width': active ? 2.7 : 1.8, 'stroke-dasharray': '5 4' };
      if (s.a.x === s.b.x && s.a.y === s.b.y) {
        element('circle', { cx: X(s.a.x), cy: Y(s.a.y), r: 4.5, fill: colors.original }, fragment);
      } else line(s.a, s.b, mark);
    });
    scene.results.forEach((r, i) => {
      if (r.kind === 'outside') return;
      if (r.kind === 'point') {
        element('circle', { cx: X(r.a.x), cy: Y(r.a.y), r: selected === i ? 7 : 5.5, class: 'pointMark' }, fragment);
      } else {
        line(r.a, r.b, { stroke: colors.visible, 'stroke-linecap': 'round', 'stroke-width': selected === i ? 5.2 : 3.4 });
      }
    });
  }
  fragment.append(labels);
  for (const [x, y, value] of marks) element('text', { x, y }, labels, format(value));
  element('text', { x: WIDTH - 17, y: clamp(axisY - 9, 16, HEIGHT - 8), 'font-weight': 700 }, labels, 'X');
  element('text', { x: clamp(axisX - 17, 4, WIDTH - 16), y: 17, 'font-weight': 700 }, labels, 'Y');
  plot.replaceChildren(fragment);
}

function fit() {
  if (!scene) view = { x: 0, y: 0, scale: 35 };
  else {
    const points = (scene.mode === 'rectangle' ? rectangleVertices(scene.shape) : scene.shape.vertices)
      .concat(scene.segments.flatMap(s => [s.a, s.b]), [{ x: 0, y: 0 }]);
    const xmin = Math.min(...points.map(p => p.x)), xmax = Math.max(...points.map(p => p.x));
    const ymin = Math.min(...points.map(p => p.y)), ymax = Math.max(...points.map(p => p.y));
    view = { x: (xmin + xmax) / 2, y: (ymin + ymax) / 2,
      scale: Math.min(280, (WIDTH - 105) / Math.max(1, xmax - xmin), (HEIGHT - 75) / Math.max(1, ymax - ymin)) };
  }
  draw();
}

function renderTrace() {
  const mid = scene.mode === 'rectangle';
  const headers = mid ? ['Шаг', 'Интервал t', 'Код A', 'Код B', 'Решение'] :
    ['Ребро', 'w', 'v', 't пересечения', 'tвход', 'tвыход', 'Решение'];
  $('traceTitle').textContent = selected === null ? 'Ход алгоритма' : 'Ход алгоритма · отрезок №' + (selected + 1);
  $('traceHint').textContent = selected === null ? 'Добавь отрезки для пошагового разбора.' : mid ?
    'Биты кода справа налево: слева, справа, снизу, сверху. t = 0 соответствует началу отрезка, t = 1 — концу.' :
    'w — расстояние со знаком от начала отрезка до линии ребра. v показывает, как оно меняется вдоль отрезка.';
  $('traceHead').innerHTML = '<tr>' + headers.map(h => '<th>' + h + '</th>').join('') + '</tr>';
  $('traceBody').replaceChildren();
  if (selected === null) return;
  const method = mid ? Clipping.midpoint : Clipping.cyrusBeck;
  const segment = scene.segments[selected];
  const steps = (mid ? method(segment, scene.shape, 1e-6, true) : method(segment, scene.shape, true)).steps;
  steps.forEach((s, i) => {
    const code = value => value.toString(2).padStart(4, '0');
    const tFormat = value => Number(value.toFixed(10)).toString().replace('.', ',');
    const values = mid ? [i + 1, '[' + tFormat(s.left) + '; ' + tFormat(s.right) + ']', code(s.codeA), code(s.codeB), s.action] :
      [s.edge, format(s.w), format(s.v), s.t === null ? '—' : format(s.t),
        Number.isFinite(s.lo) ? format(s.lo) : '∅', format(s.hi), s.action];
    const row = $('traceBody').insertRow();
    values.forEach(value => { row.insertCell().textContent = value; });
  });
}

function renderResults() {
  $('resultTables').hidden = !scene;
  $('results').replaceChildren();
  if (!scene) {
    $('summary').textContent = 'Введи данные или загрузи пример.';
    return;
  }
  const counts = scene.results.reduce((acc, r) => { acc[r.kind]++; return acc; }, { inside: 0, partial: 0, point: 0, outside: 0 });
  $('summary').textContent = names[scene.mode] + ' · целиком ' + counts.inside + ' · частично ' + counts.partial +
    ' · видимая точка ' + counts.point + ' · невидимы ' + counts.outside;
  scene.segments.forEach((s, i) => {
    const row = $('results').insertRow(), selector = document.createElement('button'), r = scene.results[i];
    row.classList.toggle('selected', selected === i);
    selector.textContent = String(i + 1);
    selector.setAttribute('aria-label', 'Шаги для отрезка ' + (i + 1));
    selector.setAttribute('aria-pressed', String(selected === i));
    selector.onclick = () => {
      const rows = $('results').rows;
      if (selected !== null) {
        rows[selected].classList.remove('selected');
        rows[selected].querySelector('button').setAttribute('aria-pressed', 'false');
      }
      selected = i;
      row.classList.add('selected');
      selector.setAttribute('aria-pressed', 'true');
      renderTrace();
      draw();
    };
    row.insertCell().append(selector);
    row.insertCell().textContent = segmentText(s);
    row.insertCell().textContent = kinds[r.kind];
    row.insertCell().textContent = r.kind === 'outside' ? '—' : r.kind === 'point' ? point(r.a) : segmentText(r);
  });
  renderTrace();
}

function setStatus(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}

function run() {
  try {
    const mode = $('mode').value, mid = mode === 'rectangle';
    const shape = mid ? Clipping.parseRectangle($('rectangle').value) : Clipping.parsePolygon($('polygon').value);
    const segments = Clipping.parseSegments($('segments').value);
    const results = segments.map(s => mid ? Clipping.midpoint(s, shape) : Clipping.cyrusBeck(s, shape));
    scene = { mode, shape, segments, results };
    scenes[mode] = { scene, text: $('segments').value };
    selected = segments.length ? 0 : null;
    setStatus('Построение обновлено.');
    fit();
    renderResults();
    return true;
  } catch (e) {
    setStatus(e.message + (scene ? ' На графике остаётся предыдущий результат.' : ''), true);
    return false;
  }
}

let currentMode = 'rectangle';
function loadMode() {
  scenes[currentMode] = { scene, text: $('segments').value };
  currentMode = $('mode').value;
  $('polygonFields').hidden = currentMode !== 'polygon';
  $('rectangleFields').hidden = currentMode !== 'rectangle';
  const saved = scenes[currentMode];
  $('segments').value = saved?.text ?? '';
  scene = saved?.scene ?? null;
  selected = scene?.segments.length ? 0 : null;
  setStatus('');
  fit();
  renderResults();
}

$('mode').onchange = loadMode;
$('run').onclick = run;
$('example').onclick = () => {
  const mode = $('mode').value, example = examples[mode];
  $(mode).value = example.shape;
  $('segments').value = example.segments;
  run();
};

$('file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 500000) throw Error('Файл должен быть меньше 500 КБ.');
    const { raw } = Clipping.parseRectangleFile(await file.text());
    if ($('mode').value !== 'rectangle') {
      $('mode').value = 'rectangle';
      loadMode();
    }
    $('rectangle').value = raw.at(-1);
    $('segments').value = raw.slice(0, -1).join('\n');
    if (run()) setStatus('Файл загружен: ' + file.name);
  } catch (e) { setStatus(e.message, true); }
  finally { event.target.value = ''; }
};

function zoom(factor, px = WIDTH / 2, py = HEIGHT / 2) {
  const old = view.scale, next = Math.min(12000, Math.max(1e-5, old * factor));
  view.x += (px - WIDTH / 2) * (1 / old - 1 / next);
  view.y -= (py - HEIGHT / 2) * (1 / old - 1 / next);
  view.scale = next;
  draw();
}

$('larger').onclick = () => zoom(1.25);
$('smaller').onclick = () => zoom(.8);
$('fit').onclick = fit;
$('plot').addEventListener('wheel', event => {
  event.preventDefault();
  const rect = $('plot').getBoundingClientRect();
  zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12, (event.clientX - rect.left) * WIDTH / rect.width,
    (event.clientY - rect.top) * HEIGHT / rect.height);
}, { passive: false });

$('plot').onpointerdown = event => {
  $('plot').setPointerCapture(event.pointerId);
  drag = { x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
};
$('plot').onpointermove = event => {
  if (!drag) return;
  const rect = $('plot').getBoundingClientRect();
  view.x = drag.viewX - (event.clientX - drag.x) * WIDTH / rect.width / view.scale;
  view.y = drag.viewY + (event.clientY - drag.y) * HEIGHT / rect.height / view.scale;
  draw();
};
$('plot').onlostpointercapture = () => { drag = null; };
draw();
