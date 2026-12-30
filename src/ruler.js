'use strict';

// Both maps are azimuthal equidistant projections. Build the two unit
// directions in each map's own orientation before zoom, rotation and pan.
function measureArc(from, to, local) {
  const rad = Math.PI/180;
  function direction(s) {
    const latitude = (local ? s.alt : s.dec)*rad;
    const longitude = (local ? -90-(s.az ?? 0) : s.ra-60)*rad;
    const r = Math.cos(latitude);
    return [r*Math.cos(longitude),r*Math.sin(longitude),Math.sin(latitude)];
  }
  const a = direction(from), b = direction(to);
  const dot = a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const tangent = b.map((v,i)=>v-dot*a[i]);
  const norm = Math.hypot(...tangent);
  const distance = Math.atan2(norm,dot);
  const degrees = distance/rad;
  const path = [];
  // Coincident points need no line. Exactly antipodal points have no
  // unique shortest arc. Do not draw through the hidden hemisphere.
  if (norm<1e-12 || (local && (from.alt<0 || to.alt<0))) return { degrees, path };
  const steps = Math.max(2,Math.ceil(degrees*2));
  for (let i=0; i<=steps; i++) {
    const angle = distance*i/steps;
    const c = Math.cos(angle), s = Math.sin(angle)/norm;
    const [x,y,z] = a.map((v,k)=>v*c+tangent[k]*s);
    const r = Math.hypot(x,y);
    const d = Math.atan2(r,z)/rad/(local ? 90 : 150);
    path.push(d>1+1e-10 ? null : r<1e-12 ? [0,0] : [x*d/r,y*d/r]);
  }
  return { degrees, path };
}

function connectRuler({ $, refresh, search }) {
  const panel = $('measure'), enabled = $('measure-enable');
  let anchor, current, local, arc, caption;
  const name = s => s.alias || s.name;
  function update() {
    panel.hidden = !enabled.checked;
    arc = caption = null;
    if (!enabled.checked) {
      anchor = null;
      return;
    }
    if (!anchor) anchor = current;
    const pair = current && anchor && current!==anchor;
    const warning = local && (anchor?.alt<0 || current?.alt<0);
    if (pair) {
      arc = measureArc(anchor,current,local);
      caption = name(anchor)+' → '+name(current)+'  '+arc.degrees.toFixed(2)+'°';
    }
    $('measure-names').textContent = pair ? name(anchor)+' → '+name(current) :
      anchor ? '起点 · '+name(anchor) : '请点选起点';
    $('measure-value').textContent = pair ? arc.degrees.toFixed(2)+'°' : anchor ? '再选一颗星' : '角距测量';
    $('measure-note').hidden = !warning;
    $('measure-base').disabled = !pair;
  }
  function select(star, horizon) {
    if (local!==horizon) anchor = null;
    current = star;
    local = horizon;
    update();
  }
  function draw(ctx, radius, scale, angle, offsetX, offsetY, bodies) {
    if (!anchor || !arc) return;
    const color = '#8af2db';
    if ((!anchor.body || bodies) && (!local || anchor.alt>=0)) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(anchor.u,anchor.v,8,0,Math.PI*2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
    if (!arc.path.length || (!bodies && (anchor.body || current.body))) return;
    ctx.save();
    ctx.translate(offsetX*radius,offsetY*radius);
    ctx.rotate(angle);
    ctx.beginPath();
    let active = false;
    for (const point of arc.path) {
      if (!point) { active = false; continue }
      const x = point[0]*radius*scale, y = point[1]*radius*scale;
      if (active) ctx.lineTo(x,y);
      else ctx.moveTo(x,y);
      active = true;
    }
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = color;
    ctx.setLineDash([5,4]);
    ctx.stroke();
    ctx.restore();
  }
  enabled.onchange = () => { update(); refresh() };
  $('measure-close').onclick = () => enabled.click();
  $('measure-find').onclick = search;
  $('measure-base').onclick = () => { anchor = current; update(); refresh() };
  return { select, draw, get anchor() { return anchor }, get caption() { return caption } };
}
