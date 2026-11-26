'use strict';

(function (root) {
  const EPS = 1e-9;
  const PARAM_EPS = 1e-12;
  const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const pointAt = ({ a, b }, t) => t === 0 ? a : t === 1 ? b :
    { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };

  function parseRows(text, columns) {
    return text.replace(/^\uFEFF/, '').split(/\r?\n/).flatMap((line, i) => {
      const value = line.split('#')[0].trim();
      if (!value) return [];
      const values = value.split(/\s+/).map(Number);
      if (values.length !== columns || values.some(n => !Number.isFinite(n) || Math.abs(n) > 1e6)) {
        throw Error('Строка ' + (i + 1) + ': нужно ' + columns + ' чисел от −10⁶ до 10⁶.');
      }
      return [values];
    });
  }

  function parseSegments(text) {
    const rows = parseRows(text, 4);
    if (rows.length > 500) throw Error('Допускается не более 500 отрезков.');
    return rows.map(([x1, y1, x2, y2]) => ({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 } }));
  }

  function rectangleFrom([xmin, ymin, xmax, ymax]) {
    if (!(xmin < xmax && ymin < ymax)) throw Error('Нужно Xmin < Xmax и Ymin < Ymax.');
    return { xmin, ymin, xmax, ymax };
  }

  function parseRectangle(text) {
    const rows = parseRows(text, 4);
    if (rows.length !== 1) throw Error('Введите одну строку координат прямоугольника.');
    return rectangleFrom(rows[0]);
  }

  function parseRectangleFile(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.split('#')[0].trim()).filter(Boolean);
    const rawCount = lines.shift();
    const count = Number(rawCount);
    if (!/^\d+$/.test(rawCount || '') || !Number.isSafeInteger(count) || count > 500 || lines.length !== count + 1) {
      throw Error('Формат файла: N (0–500), затем ровно N строк отрезков и одна строка окна.');
    }
    return { segments: parseSegments(lines.slice(0, count).join('\n')), rectangle: parseRectangle(lines[count]), raw: lines };
  }

  function parsePolygon(text) {
    const vertices = parseRows(text, 2).map(([x, y]) => ({ x, y }));
    if (vertices.length < 3 || vertices.length > 100) throw Error('Нужно от 3 до 100 вершин.');
    if (new Set(vertices.map(p => p.x + ',' + p.y)).size !== vertices.length) {
      throw Error('Вершины должны быть уникальны. Первую вершину в конце повторять не нужно.');
    }
    let area = 0;
    for (let i = 1; i < vertices.length - 1; i++) {
      area += cross(subtract(vertices[i], vertices[0]), subtract(vertices[i + 1], vertices[0]));
    }
    if (area === 0) throw Error('У многоугольника должна быть ненулевая площадь.');
    const sign = Math.sign(area);
    const edges = vertices.map((a, i) => {
      const v = subtract(vertices[(i + 1) % vertices.length], a);
      const length = Math.hypot(v.x, v.y);
      return { a, normal: { x: -sign * v.y / length, y: sign * v.x / length } };
    });
    for (const edge of edges) {
      if (vertices.some(v => dot(edge.normal, subtract(v, edge.a)) < -EPS)) {
        throw Error('Введите выпуклый многоугольник. Вершины должны идти по контуру.');
      }
    }
    // Коллинеарные соседи допустимы, если обход по ребру не разворачивается.
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i], b = vertices[(i + 1) % vertices.length], c = vertices[(i + 2) % vertices.length];
      if (dot(edges[i].normal, subtract(c, a)) <= EPS && dot(subtract(b, a), subtract(c, b)) < 0) {
        throw Error('На контуре есть обратный ход по ребру.');
      }
    }
    return { vertices, edges };
  }

  function outcode(p, r) {
    return (p.x < r.xmin ? 1 : 0) | (p.x > r.xmax ? 2 : 0) |
      (p.y < r.ymin ? 4 : 0) | (p.y > r.ymax ? 8 : 0);
  }

  function result(segment, lo, hi, steps) {
    if (lo > hi + PARAM_EPS) return { kind: 'outside', steps };
    if (hi < lo) lo = hi = (lo + hi) / 2;
    const a = pointAt(segment, lo), b = pointAt(segment, hi);
    const kind = Math.hypot(a.x - b.x, a.y - b.y) <= EPS ? 'point' :
      lo === 0 && hi === 1 ? 'inside' : 'partial';
    return { kind, a, b, lo, hi, steps };
  }

  function midpoint(segment, rectangle, precision = 1e-6, trace = false) {
    const delta = subtract(segment.b, segment.a), length = Math.hypot(delta.x, delta.y);
    if (!(precision > 0)) throw Error('Точность должна быть положительной.');
    const steps = [], pending = [[0, 1, 0]];
    let lo = Infinity, hi = -Infinity;
    const accept = t => { lo = Math.min(lo, t); hi = Math.max(hi, t); };
    // Уточняем только координаты пересечений внутри последнего узкого интервала.
    const edgeParameters = [
      ...(delta.x ? [rectangle.xmin, rectangle.xmax].map(x => (x - segment.a.x) / delta.x) : []),
      ...(delta.y ? [rectangle.ymin, rectangle.ymax].map(y => (y - segment.a.y) / delta.y) : []),
    ];
    const relaxed = { xmin: rectangle.xmin - EPS, xmax: rectangle.xmax + EPS,
      ymin: rectangle.ymin - EPS, ymax: rectangle.ymax + EPS };

    while (pending.length) {
      const [left, right, depth] = pending.pop();
      const codeA = outcode(pointAt(segment, left), rectangle), codeB = outcode(pointAt(segment, right), rectangle);
      let action;
      if ((codeA | codeB) === 0) {
        accept(left); accept(right); action = 'Принять';
      } else if (codeA & codeB) {
        action = 'Отбросить';
      } else if (length * (right - left) <= precision || depth >= 52) {
        if (!codeA) accept(left);
        if (!codeB) accept(right);
        for (const t of edgeParameters) {
          if (t >= left && t <= right && !outcode(pointAt(segment, t), relaxed)) accept(t);
        }
        action = 'Уточнить на границе';
      } else {
        const mid = (left + right) / 2;
        pending.push([mid, right, depth + 1], [left, mid, depth + 1]);
        action = 'Разделить';
      }
      if (trace) steps.push({ left, right, codeA, codeB, action });
    }
    return result(segment, lo, hi, steps);
  }

  function cyrusBeck(segment, polygon, trace = false) {
    const direction = subtract(segment.b, segment.a), steps = [];
    let lo = 0, hi = 1;
    for (const [i, { a, normal }] of polygon.edges.entries()) {
      const w = dot(normal, subtract(segment.a, a)), v = dot(normal, direction);
      let action, t = null;
      if (Math.abs(v) <= 1e-13) {
        action = w < -EPS ? 'Параллелен и снаружи' : 'Параллелен: без ограничения';
        if (w < -EPS) lo = Infinity;
      } else {
        t = -w / v;
        if (v > 0) { lo = Math.max(lo, t); action = 'Ограничить вход'; }
        else { hi = Math.min(hi, t); action = 'Ограничить выход'; }
      }
      if (trace) steps.push({ edge: i + 1, w, v, t, lo, hi, action });
      if (lo > hi + PARAM_EPS) break;
    }
    // При округлении интервал касания может инвертироваться на доли пикселя.
    if (lo <= hi + PARAM_EPS) {
      lo = Math.min(1, Math.max(0, lo));
      hi = Math.min(1, Math.max(0, hi));
    }
    return result(segment, lo, hi, steps);
  }

  root.Clipping = { parseSegments, parseRectangle, parseRectangleFile, parsePolygon, midpoint, cyrusBeck, outcode };
})(globalThis);
