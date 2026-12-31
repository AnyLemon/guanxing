'use strict';

// The index follows the traditional sequence. The stars themselves use an
// azimuthal equidistant projection of J2000 coordinates about the north pole.
function createChart(canvas, catalog, onSelect, clock, ruler) {
  let ctx = canvas.getContext('2d');
  const tip = document.querySelector('#tooltip');
  const tau = 2 * Math.PI;
  const serif = '"STZhongsong","Songti SC","SimSun",serif';
  const gold = '#f3cc80', pale = '#ffebbd';
  const layers = { lines: true, grid: true, labels: true, extra: true, bodies: true };
  const { stars, figures, namedStars, mansions, bodies } = catalog;
  const localTargets = [...bodies, ...namedStars];
  for (const s of stars.values()) {
    s.vector = clock.vector(s.ra, s.dec);
    s.x = s.fixedX;
    s.y = s.fixedY;
  }
  let local = false, sun = null;
  const landmarks = [11767, 69673, 32349, 91262, 97649, 102098, 113368, 24608, 54061, 80763, 27989, 65474];
  const starName = s => s.alias || s.name;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  let cx, cy, radius, edge, band, font, density;
  let scale = 1, angle = 0, offsetX = 0, offsetY = 0;
  let selected = mansions[0], focused = selected.main, area = null;
  let hover = null, frame = 0;
  const labels = [];
  const isPrimary = f => local ? f === selected || f.kind === 'mansion' : area ? f.area === area : f.kind === 'mansion';
  const visible = f => f.kind === 'body' ? local && layers.bodies : layers.extra || isPrimary(f);
  let magnitudeLimit = Infinity;
  const plotted = s => (!local || s.alt >= 0) &&
    (s.body || s === focused || s === ruler.anchor || s.mag <= magnitudeLimit);
  function indexGeometry() {
    const items = area ? area.figures : mansions;
    const step = tau / items.length;
    // The eight names are a fixed menu, independent of the rotation of the field.
    const first = area ? -tau/4 + step/2 : Math.PI - 3 * step + angle;
    return { items, first, step };
  }
  const fog = document.createElement('canvas'), horizonFog = document.createElement('canvas');
  let hazeTimer;

  function circle(x, y, r, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    if (fill) { ctx.fillStyle = fill; ctx.fill() }
    if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke() }
  }
  function line(a, b, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function glint(x, y, r, color) {
    ctx.beginPath();
    for (let j = 0; j < 8; j++) {
      const [u, v] = polar(j % 2 ? r * .16 : r, j * tau / 8);
      ctx.lineTo(x + u, y + v);
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color + 'b0');
    g.addColorStop(.3, color + '38');
    g.addColorStop(1, color + '00');
    circle(x, y, r, g);
  }

  // A soft backdrop built from the local concentration of catalogue stars.
  // This layer is decorative, separate from the individual plotted points.
  function prepareFog(background) {
    const size = 1024;
    background.width = background.height = size;
    const brush = document.createElement('canvas');
    brush.width = brush.height = 80;
    const b = brush.getContext('2d');
    const gradient = b.createRadialGradient(40, 40, 0, 40, 40, 40);
    gradient.addColorStop(0, '#5da8ef24');
    gradient.addColorStop(.4, '#436fc30e');
    gradient.addColorStop(1, '#395ca400');
    b.fillStyle = gradient;
    b.fillRect(0, 0, 80, 80);
    const f = background.getContext('2d');
    f.globalCompositeOperation = 'lighter';
    for (const s of stars.values()) {
      if (local && s.alt < 0) continue;
      const r = 8 + 26 * ((s.hip % 103) / 103);
      f.drawImage(brush, (1 + s.x) * size / 2 - r, (1 + s.y) * size / 2 - r, r * 2, r * 2);
    }
  }

  function drawCompass() {
    const names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    const rim = radius + 9;
    circle(0, 0, edge + 4, null, '#bd996e88');
    circle(0, 0, edge, null, '#f3cc80a6');
    circle(0, 0, rim, null, '#b9986980');
    circle(0, 0, radius, null, '#eacd8c88');
    for (let i = 0; i < 360; i += 2) {
      const a = angle - tau/4 - tau*i/360;
      const major = i % 10 === 0;
      line(polar(radius + 1, a), polar(radius + (major ? 9 : 4), a), major ? '#ffe1acbf' : '#d5bc8f70', .9);
    }
    for (const [i, name] of names.entries()) {
      const a = angle - tau/4 - i*tau/8;
      const minor = i % 2;
      ctx.font = (minor ? font*.83 : font*1.12) + 'px ' + serif;
      ctx.fillStyle = i === 0 ? gold : minor ? '#a8bfd5' : pale;
      ctx.fillText(name, ...polar(rim + band/2, a));
      if (!minor) glint(...polar(edge + 3, a), i ? 5 : 9, gold);
      if (radius > 180 && i % 2 === 0) {
        ctx.font = '13px Georgia, serif';
        ctx.fillStyle = '#d3b883';
        ctx.fillText((i*45) + '°', ...polar(edge + 23, a));
      }
    }
    if (focused && focused.alt >= 0 && focused.az !== null) {
      const a = angle - tau/4 - tau*focused.az/360;
      const [x, y] = polar(edge + 3, a);
      glow(x, y, 13, gold);
      glint(x, y, 7, pale);
    }
  }

  function drawIndex() {
    if (local) return drawCompass();
    const { items, first, step } = indexGeometry();
    const rim = radius + 9;
    const outer = edge + 4;
    circle(0, 0, edge, null, '#d6bb87a6');
    circle(0, 0, outer, null, '#bd996e7a', .8);
    circle(0, 0, rim, null, '#b9986980');
    circle(0, 0, radius, null, '#eacd8c88');
    ctx.font = font + 'px ' + serif;
    for (const [i, item] of items.entries()) {
      const a = first + i * step, a0 = a - step / 2;
      const active = selected === item;
      const color = item.color;
      const over = hover?.figure === item;
      ctx.beginPath();
      ctx.arc(0, 0, edge - 1, a0, a0 + step);
      ctx.arc(0, 0, rim, a0 + step, a0, true);
      ctx.closePath();
      ctx.fillStyle = active ? '#d8aa5d59' : over ? color + '42' : color + '0e';
      ctx.fill();
      if (active) { ctx.strokeStyle = gold; ctx.lineWidth = 1.4; ctx.stroke() }
      line(polar(rim, a0), polar(edge, a0), '#efd09961', .8);
      ctx.beginPath();
      ctx.arc(0, 0, edge - 2, a0 + .003, a0 + step - .003);
      ctx.strokeStyle = active ? gold : color + 'a0';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      const ticks = area ? 35 : 10;
      for (let j = 0; j < ticks; j++) {
        const t = a0 + j * step / ticks;
        line(polar(radius + 1, t), polar(radius + (j % 5 === 0 ? 8 : 4), t), j % 5 === 0 ? '#efd292bb' : '#d5bc8f91', .8);
      }
      ctx.fillStyle = active ? '#ffe0a3' : color;
      const labelRadius = rim + band / 2 - 1;
      if (area) {
        // Set each glyph tangent to the arc. Reverse the baseline on the
        // bottom half so the type never reads upside down.
        const dir = Math.sin(a) > 0 ? -1 : 1;
        const spacing = Math.min(font * 1.38 / labelRadius, step * .82 / item.name.length);
        [...item.name].forEach((char, k) => {
          const t = a + dir * (k - (item.name.length - 1) / 2) * spacing;
          ctx.save();
          ctx.translate(...polar(labelRadius, t));
          ctx.rotate(t + dir * tau / 4);
          ctx.fillText(char, 0, .5);
          ctx.restore();
        });
      } else {
        const [x, y] = polar(labelRadius, a);
        ctx.fillText(item.name, x, y + .7);
      }
      if (active) {
        const [u, v] = polar(outer, a);
        glow(u, v, 13, gold);
        glint(u, v, 9, pale);
      }
      if (i % (area ? 2 : 7) === 0) {
        const [u, v] = polar(outer, a0);
        circle(u, v, 4.5, '#09182a', '#c7a268');
        glint(u, v, 8, gold);
      }
    }
    if (area) {
      const y = outer + font * .93;
      ctx.fillStyle = pale;
      ctx.fillText(area.name, 0, -y);
      for (const side of [-1, 1]) {
        const d = side * font * (area.name.length / 2 + .6);
        line([d, -y], [d + side * font * 2, -y], '#d3af6fa1');
        glint(d, -y, 4, gold);
      }
      return;
    }
    ctx.font = font + 'px ' + serif;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI + i * tau / 4 + angle;
      const [x, y] = polar(outer + font * .93, a);
      ctx.fillStyle = '#f2d59e';
      ctx.fillText('东北西南'[i], x, y + 1);
      for (const dir of [-1, 1]) {
        const start = a + dir * font * .94 / outer;
        const end = a + dir * font * 2.1 / outer;
        ctx.beginPath();
        ctx.arc(0, 0, outer + font * .9, start, end, dir < 0);
        ctx.strokeStyle = '#d3af6fa1';
        ctx.stroke();
      }
    }
  }

  function drawField() {
    const r = radius * scale;
    ctx.save();
    ctx.translate(offsetX * radius, offsetY * radius);
    ctx.rotate(angle);
    if (magnitudeLimit === Infinity && (!local || horizonFog.width)) {
      ctx.globalAlpha = local ? .23 : .30;
      ctx.drawImage(local ? horizonFog : fog, -r, -r, 2 * r, 2 * r);
      ctx.globalAlpha = 1;
    }
    if (layers.grid && local) {
      for (let i = 1; i <= 5; i++) {
        ctx.setLineDash(i % 2 ? [2, 4] : []);
        circle(0, 0, r*i/6, null, i % 2 ? '#aac4e445' : '#b5d3f46b');
      }
      ctx.setLineDash([]);
      for (let i = 0; i < 12; i++) {
        line(polar(r*.035, i*tau/12), polar(r, i*tau/12), i%3 ? '#b3cbe030' : '#dac49868');
      }
      glint(0, 0, 5, '#b9d2eeae');
    } else if (layers.grid) {
      for (let i = 1; i <= 9; i++) {
        const equator = i === 6;
        ctx.setLineDash(i % 2 ? [2, 4] : []);
        circle(0, 0, i * r / 10, null, equator ? '#e1bd805c' : '#aec7e443', equator ? 1 : .7);
      }
      ctx.setLineDash([]);
      for (let i = 0; i < 24; i++) {
        const a = (i - 4) * tau / 24;
        line(polar(r * .1, a), polar(r, a), i % 6 ? '#b3cbe029' : '#dac4984d', .7);
      }
    }
    ctx.restore();
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const z = Math.pow(scale, .34) * clamp(radius / 265, .66, 1.14);
    for (const s of stars.values()) {
      const x = s.u = (s.x * cos - s.y * sin) * r + offsetX * radius;
      const y = s.v = (s.x * sin + s.y * cos) * r + offsetY * radius;
      if (!plotted(s) || x*x + y*y > radius * radius) continue;
      const size = Math.max(.34, 1.68 - .218 * s.mag) * z;
      if (s.mag < 2.3) {
        const warm = s.hip === 80763 || s.hip === 27989 || s.hip === 21421;
        glow(x, y, size * 7, warm ? '#ef9467' : '#8abdf8');
        if (s.mag < 1.45) glint(x, y, size * 4.7, warm ? '#ffcd9e' : '#deefff');
      }
      ctx.globalAlpha = clamp((7.35 - s.mag) * .22 * z, .16, 1);
      ctx.fillStyle = s.hip % 7 === 0 ? '#ffebc8' : '#e2ecff';
      if (size < .95) ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
      else circle(x, y, size, '#f1f6ff');
    }
    ctx.globalAlpha = 1;
    if (local) for (const s of bodies) {
      s.u = (s.x*cos - s.y*sin)*r + offsetX*radius;
      s.v = (s.x*sin + s.y*cos)*r + offsetY*radius;
    }
  }

  // Schematic discs. The Moon shows its illuminated fraction, with the same
  // left/right convention as the planner, independent of chart rotation.
  function drawBody(s) {
    const { u, v, body, color } = s;
    if (s.alt < 0 || Math.hypot(u, v) > radius) return;
    const r = body === 'Sun' || body === 'Moon' ? 6.3 : clamp(3.2 - .24*s.mag, 2.4, 4.6);
    glow(u, v, r * (hover?.star === s || focused === s ? 6 : 4), color);
    if (body === 'Moon') {
      circle(u, v, r, '#273853', color, .8);
      ctx.save();
      ctx.translate(u, v);
      if (!s.waxing) ctx.scale(-1, 1);
      ctx.beginPath();
      ctx.arc(0, 0, r, -tau/4, tau/4);
      ctx.ellipse(0, 0, r*Math.abs(s.fraction*2-1), r, 0, tau/4, 3*tau/4, s.fraction < .5);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    } else {
      circle(u, v, r, color, body === 'Sun' ? pale : '#fff4dc', .75);
      if (body === 'Saturn') {
        ctx.beginPath();
        ctx.ellipse(u, v, r*1.85, r*.45, -.47, 0, tau);
        ctx.strokeStyle = '#f1d79c';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
  }

  function drawFigure(figure) {
    const { segments, members } = figure;
    const active = selected === figure, extra = !isPrimary(figure);
    if (!visible(figure)) return;
    const over = hover?.figure === figure;
    const wall = !extra && area && figure.title.endsWith('垣');
    const color = active || over ? gold : extra ? '#adcced' : figure.color;
    const emphasis = active || over || (wall && selected === area);
    ctx.globalAlpha = extra && !over ? (area ? .49 : .8) : 1;
    if (layers.lines) {
      for (const [a, b] of segments) {
        if (!plotted(a) || !plotted(b)) continue;
        line([a.u, a.v], [b.u, b.v], color + (emphasis ? 'ff' : extra ? '88' : 'de'), emphasis ? 1.85 : 1.1);
      }
    }
    for (const s of members) {
      if (!plotted(s)) continue;
      const {u, v} = s;
      if (emphasis) glow(u, v, active || over ? 15 : 9, color);
      const size = Math.max(extra ? 1.15 : 1.5, 2.85 - s.mag * .27) * clamp(radius * scale / 215, .69, 1.12);
      circle(u, v, size + (active ? .9 : 0), active ? pale : color);
      if (s.mag < 2 || active) circle(u, v, 1.1, '#fff');
    }
    ctx.globalAlpha = 1;
  }

  function drawLabels() {
    const marked = local && (focused?.alt < 0 || (focused?.body && !layers.bodies)) ? null : focused;
    labels.length = 0;
    const small = radius < 205;
    const h = small ? 11 : 13;
    const points = (local ? localTargets : namedStars).filter(s => visible(s.figure) && plotted(s));
    const segments = layers.lines ? (area ? area.figures : mansions).flatMap(f => f.segments)
      .filter(([a,b]) => plotted(a) && plotted(b)) : [];
    const directions = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    // A segment crosses a label if their bounding boxes overlap and the
    // rectangle straddles the line. Try a clearer side of the star first.
    function crosses(x, y, halfWidth, halfHeight) {
      return segments.some(([a, b]) => {
        if (Math.min(a.u, b.u) > x + halfWidth || Math.max(a.u, b.u) < x - halfWidth ||
            Math.min(a.v, b.v) > y + halfHeight || Math.max(a.v, b.v) < y - halfHeight) return false;
        const dx = b.u - a.u, dy = b.v - a.v;
        return Math.abs(dx * (a.v - y) - dy * (a.u - x)) <=
          halfWidth * Math.abs(dy) + halfHeight * Math.abs(dx);
      });
    }
    function label(star, text, active) {
      if (!plotted(star) || labels.some(b=>b.star===star)) return;
      const {u, v} = star;
      if (u*u + v*v > radius * radius) return;
      ctx.font = (active ? h + 1 : h) + 'px ' + serif;
      const w = ctx.measureText(text).width;
      const gap = active ? 14 : star.body ? 10 : 8;
      // Prefer a close placement that leaves both circled and ordinary stars visible.
      let best = null;
      for (const [dx, dy] of directions) {
        const x = u + dx * (w / 2 + gap) * (u > 0 ? -1 : 1), y = v + dy * (h / 2 + gap);
        if (Math.hypot(Math.abs(x) + w / 2, Math.abs(y) + h / 2) > radius - 1) continue;
        if (labels.some(b => Math.abs(b.x - x) < (w + b.w)/2 + 5 && Math.abs(b.y - y) < h + 5)) continue;
        if (marked && !active && Math.abs(marked.u-x) < w/2 + 14 && Math.abs(marked.v-y) < h/2 + 14) continue;
        let penalty = crosses(x, y, w/2 + 1, h/2 + 1) ? .75 : 0;
        for (const p of points) {
          if (Math.abs(p.u - x) < w/2 + 4 && Math.abs(p.v - y) < h/2 + 4) {
            penalty += p.figure === selected ? 5 : 1;
          }
        }
        if (!best || best.penalty > penalty) best = {x, y, penalty};
        if (!penalty) break;
      }
      if (!best || (!active && best.penalty > 1)) return;
      const {x, y} = best;
      labels.push({x, y, w, h, star});
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#061325c4';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = active ? '#ffe0a5' : star.color || '#c5d6ed';
      ctx.fillText(text, x, y);
    }
    if (marked) {
      circle(marked.u, marked.v, 8, null, gold, 1.2);
      circle(marked.u, marked.v, 11, null, '#f1bf6380', .8);
    }
    if (!layers.labels) return;
    if (marked) label(marked, starName(marked), true);
    if (ruler.anchor && ruler.anchor !== marked && (layers.bodies || !ruler.anchor.body)) {
      label(ruler.anchor,starName(ruler.anchor),true);
    }
    if (marked && scale >= 2) {
      for (const s of selected.members) if (s !== marked) label(s, starName(s), false);
    }
    if (local) {
      if (layers.bodies) for (const s of bodies) if (s !== marked) label(s, s.name, false);
      const markedFigures = new Set();
      for (const s of brightStars) {
        if (s === marked || !visible(s.figure) || s.alt < 0 || (s.figure === selected && scale >= 2) ||
            (scale < 1.5 && markedFigures.has(s.figure))) continue;
        const previous = labels.length;
        label(s, starName(s), false);
        if (labels.length > previous) markedFigures.add(s.figure);
        if (labels.length >= (small ? 7 : 14)) break;
      }
      return;
    }
    if (area) {
      for (const f of area.figures) {
        if (selected !== f) label(f.main, f.title, false);
      }
      return;
    }
    for (const id of landmarks) {
      const s = stars.get(id);
      if (s === marked || !visible(s.figure) || (scale >= 2 && s.figure === selected)) continue;
      if (small && scale < 1.5 && ![11767, 32349, 69673, 91262].includes(id)) continue;
      label(s, starName(s), false);
    }
    if (scale >= 1.7) {
      for (const {main} of mansions) {
        if (scale >= 2 && main.figure === selected) continue;
        if (main !== marked && !landmarks.includes(main.hip)) label(main, main.name, false);
      }
    }
  }

  function render() {
    frame = 0;
    draw();
  }
  function draw() {
    // A hidden or temporarily collapsed stage has no drawable circle.
    if (edge <= band + 9) return;
    ctx.setTransform(density, 0, 0, density, cx * density, cy * density);
    ctx.clearRect(-cx, -cy, 2 * cx, 2 * cy);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const base = ctx.createRadialGradient(0, 0, 0, 0, 0, edge);
    base.addColorStop(0, local ? '#10233d' : '#102540');
    base.addColorStop(.82, '#091932');
    base.addColorStop(1, local ? sun.alt > -6 ? '#3f546b' : '#142f49' : '#061528');
    circle(0, 0, edge, base);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.clip();
    drawField();
    for (const f of figures) if (!isPrimary(f)) drawFigure(f);
    for (const f of figures) if (isPrimary(f) && f !== selected) drawFigure(f);
    if (selected !== area && selected.kind !== 'body') drawFigure(selected);
    if (local && layers.bodies) {
      for (const s of bodies) if (s !== focused) drawBody(s);
      if (focused?.body) drawBody(focused);
    }
    ruler.draw(ctx,radius,scale,angle,offsetX,offsetY,layers.bodies);
    drawLabels();
    ctx.restore();
    drawIndex();
  }
  function redraw() { if (!frame) frame = requestAnimationFrame(render) }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    density = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(rect.width * density);
    canvas.height = Math.round(rect.height * density);
    layout(rect.width,rect.height);
    redraw();
  }
  function layout(width,height) {
    cx = width/2;
    cy = height/2;
    font = clamp(Math.min(cx, cy) / 17, 13, 20);
    edge = Math.min(cx, cy) - font * 1.7 - 6;
    band = Math.round(font * 1.88);
    radius = Math.max(10, edge - 9 - band);
  }
  function snapshot() {
    // Draw from the star catalog at export resolution, independently of a
    // phone's viewport. Repaint the interactive chart to restore hit targets.
    const image = document.createElement('canvas');
    image.width = image.height = 1440;
    const previous = { ctx, density, cx, cy, hover };
    try {
      ctx = image.getContext('2d');
      if (!ctx) throw new Error('浏览器无法绘制高清星图');
      density = 2;
      hover = null;
      layout(720,720);
      if (local && !horizonFog.width) prepareFog(horizonFog);
      draw();
      return { image, scale, measurement:ruler.caption };
    } finally {
      ctx = previous.ctx;
      density = previous.density;
      hover = previous.hover;
      layout(previous.cx*2,previous.cy*2);
      draw();
    }
  }

  function constrainPan() {
    const length = Math.hypot(offsetX, offsetY);
    const limit = scale - 1;
    if (length > limit) {
      offsetX *= limit / length;
      offsetY *= limit / length;
    }
  }
  function zoom(value, x = 0, y = 0) {
    const target = value < 1 + 1e-9 ? 1 : clamp(value, 1, 6);
    const ratio = target / scale;
    offsetX = x / radius * (1 - ratio) + ratio * offsetX;
    offsetY = y / radius * (1 - ratio) + ratio * offsetY;
    scale = target;
    constrainPan();
    // Keep small pinch and trackpad deltas. Only 1.0× allows rotation.
    const rounded = scale.toFixed(1);
    const prefix = scale > 1 && rounded === '1.0' ? '>' : scale < 6 && rounded === '6.0' ? '<' : '';
    document.querySelector('#zoom').textContent = prefix + rounded + '×';
    document.querySelector('#minus').disabled = scale === 1;
    document.querySelector('#plus').disabled = scale === 6;
    clearHover();
    redraw();
  }
  function centerOn(x, y) {
    offsetX = -scale * (x * Math.cos(angle) - y * Math.sin(angle));
    offsetY = -scale * (x * Math.sin(angle) + y * Math.cos(angle));
    constrainPan();
  }
  function frameSelection(members = selected.members) {
    const xs = members.map(s => s.x), ys = members.map(s => s.y);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const y = (Math.min(...ys) + Math.max(...ys)) / 2;
    const r = Math.max(...members.map(s => Math.hypot(s.x - x, s.y - y)));
    // Include the whole group with room for labels, even if it is just one star.
    zoom(Math.min(selected === area ? 3.6 : 5, .77 / Math.max(r, .01)));
    centerOn(x, y);
  }
  function select(entry, star = null, keepView = false) {
    const previousArea = area;
    selected = entry;
    area = entry.kind === 'area' ? entry : entry.area;
    focused = star || entry.main;
    ruler.select(focused,local);
    if (ruler.caption && !keepView && (!local || (focused.alt>=0 && ruler.anchor.alt>=0))) {
      if (local && scale===1) redraw();
      else {
        // When a search crosses figures, keep both ends in the field of view.
        const pair = [ruler.anchor,focused];
        frameSelection(pair);
        const c = Math.cos(angle), s = Math.sin(angle);
        if (pair.some(p => Math.hypot((p.x*c-p.y*s)*scale+offsetX,
          (p.x*s+p.y*c)*scale+offsetY) > .98)) zoom(1);
      }
      clearHover();
      return;
    }
    if (local) {
      if (!keepView && scale > 1 && focused?.alt >= 0) centerOn(focused.x, focused.y);
      clearHover();
      redraw();
      return;
    }
    if (!keepView) {
      if (area) frameSelection();
      else if (previousArea) zoom(1);
      else centerOn(focused.x, focused.y);
    } else if (focused && Math.hypot(focused.u, focused.v) > radius - 12) {
      centerOn(focused.x, focused.y);
    }
    clearHover();
    redraw();
  }
  function reset() {
    angle = 0;
    zoom(1);
    canvas.dispatchEvent(new Event('skyreset'));
  }
  function face(azimuth, track = false) {
    // Before rotation, the selected horizon point has screen angle
    // -90° - azimuth. Rotate it to the bottom of the instrument (+90°).
    angle = (180 + azimuth) % 360 * tau / 360;
    if (track && focused?.alt >= 0) centerOn(focused.x, focused.y);
    else zoom(1);
    clearHover();
    redraw();
  }
  function limitMagnitude(value) {
    magnitudeLimit = value;
    clearHover();
    redraw();
  }
  const brightStars = [...namedStars].sort((a,b) => a.mag-b.mag);
  function setHorizon(ms, site) {
    clearTimeout(hazeTimer);
    if (!!site !== local) reset();
    local = !!site;
    if (local) {
      const matrix = clock.rotation(ms, site);
      for (const s of bodies) Object.assign(s, clock.bodyAt(s.body, ms, site));
      sun = bodies.find(s => s.body === 'Sun');
      for (const s of stars.values()) clock.project(s.vector, matrix, s);
      // Defer decorative density until the user stops moving the slider.
      horizonFog.width = 0;
      hazeTimer = setTimeout(() => { prepareFog(horizonFog); redraw() }, 100);
    } else {
      for (const s of stars.values()) {
        s.x = s.fixedX;
        s.y = s.fixedY;
      }
    }
    clearHover();
    redraw();
    return sun;
  }
  function position(event) {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left - cx, y: event.clientY - box.top - cy };
  }
  function hit({ x, y }, touch = false) {
    const d = Math.hypot(x, y);
    if (d > edge + 7 || (local && d > radius)) return null;
    if (d > radius) {
      const { items, first, step } = indexGeometry();
      const index = (Math.round((Math.atan2(y, x) - first) / step) % items.length + items.length) % items.length;
      const figure = items[index];
      return { figure, text: figure.title + ' · ' + (area ? figure.members.length + ' 星' : figure.star) };
    }
    const hitLabel = labels.find(b => Math.abs(x - b.x) <= b.w/2 + 2 && Math.abs(y - b.y) <= b.h/2 + 1);
    let nearest = null, distance = touch ? 16 : 9;
    for (const s of local ? localTargets : namedStars) {
      if (!visible(s.figure) || !plotted(s)) continue;
      const delta = Math.hypot(s.u - x, s.v - y);
      if (delta < distance && Math.hypot(s.u, s.v) <= radius) {
        nearest = s;
        distance = delta;
      }
    }
    if (hitLabel && distance > 4) nearest = hitLabel.star;
    if (!nearest) return null;
    return { figure: nearest.figure, star: nearest, text: nearest.label + ' · ' + nearest.mag.toFixed(2) + ' 等' };
  }
  function clearHover() {
    if (hover) redraw();
    hover = null;
    tip.hidden = true;
    canvas.style.cursor = '';
  }
  function showHover(result, point) {
    if (!result) return clearHover();
    if (hover?.text !== result.text) redraw();
    hover = result;
    canvas.style.cursor = 'pointer';
    tip.textContent = result.text;
    tip.hidden = false;
    tip.style.left = clamp(point.x + cx + 13, 2, cx * 2 - tip.offsetWidth - 2) + 'px';
    tip.style.top = Math.max(0, point.y + cy - 44) + 'px';
  }

  const pointers = new Map();
  let start, dragged;
  function pair() {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    clearHover();
    canvas.setPointerCapture(event.pointerId);
    start = position(event);
    pointers.set(event.pointerId, start);
    dragged = pointers.size > 1;
  });
  canvas.addEventListener('pointermove', event => {
    const p = position(event);
    const last = pointers.get(event.pointerId);
    if (!last) {
      if (event.pointerType === 'mouse') showHover(hit(p), p);
      return;
    }
    const pinch = pointers.size > 1 ? pair() : null;
    pointers.set(event.pointerId, p);
    if (!dragged && Math.hypot(p.x - start.x, p.y - start.y) < 4) return;
    dragged = true;
    if (pinch) {
      const now = pair();
      if (pinch.distance > 1) zoom(scale * now.distance / pinch.distance, now.x, now.y);
    } else if (scale > 1) {
      offsetX += (p.x - last.x) / radius;
      offsetY += (p.y - last.y) / radius;
      constrainPan();
    } else {
      if (Math.hypot(p.x, p.y) < 14) return;
      angle = (angle + Math.atan2(p.y, p.x) - Math.atan2(last.y, last.x)) % tau;
      canvas.dispatchEvent(new Event('skyrotate'));
    }
    redraw();
  });
  canvas.addEventListener('pointerup', event => {
    if (!pointers.delete(event.pointerId) || dragged) return;
    const p = position(event);
    const result = hit(p, event.pointerType !== 'mouse');
    if (result) onSelect(result.figure, result.star, !!result.star);
    if (result?.star && event.pointerType === 'mouse') showHover(result, p);
    else clearHover();
  });
  canvas.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId));
  canvas.addEventListener('pointercancel', e => pointers.delete(e.pointerId));
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') clearHover() });
  canvas.addEventListener('wheel', event => {
    const p = position(event);
    if (Math.hypot(p.x, p.y) > edge || event.ctrlKey) return;
    event.preventDefault();
    const amount = event.deltaMode === 1 ? 20 : 1;
    zoom(scale * Math.exp(-event.deltaY * amount * .002), p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['+', '=', '-', '0'].includes(e.key)) {
      e.preventDefault();
      if (e.key === '0') reset();
      else document.querySelector(e.key === '-' ? '#minus' : '#plus').click();
    }
  });
  document.querySelector('#plus').onclick = () => {
    zoom(scale + .5);
    if (focused && (!local || focused.alt >= 0)) centerOn(focused.x, focused.y);
  };
  document.querySelector('#minus').onclick = () => zoom(scale - .5);
  document.querySelector('#reset').onclick = reset;
  for (const checkbox of document.querySelectorAll('[data-layer]')) {
    checkbox.onchange = () => {
      layers[checkbox.dataset.layer] = checkbox.checked;
      clearHover();
      redraw();
    };
  }
  prepareFog(fog);
  resize();
  new ResizeObserver(resize).observe(canvas);
  zoom(1);
  function inspect() {
    reset();
    if (!local) frameSelection();
  }
  return { select, reset, setHorizon, brightStars, face, limitMagnitude, inspect, snapshot, redraw,
    moon:catalog.targets.get('body:Moon') };
}
