// 住宅平面配置圖：直接讀 3D 模型的單一資料來源 src/data/layout.ts（牆、開口、門、窗簾盒、家具），平面圖與模型永遠同步。
// 用法：node tools/gen-plan.mjs [輸出路徑…]（預設 docs/嵐與悠_住宅尺寸配置_v5.svg）。單位 px = cm。
// 取代舊的 tools/gen_plan.py（V4，座標是手抄的）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CURTAIN_BOX, doors, floorZones, items, site, solidBlocks, spaces, walls, windowSpecs } from '../src/data/layout.ts';

const FONT = 'Noto Sans CJK TC, Noto Sans TC, Microsoft JhengHei, sans-serif';
const WALL = '#30373a', WOOD = '#8c6a51', WOOD_LINE = '#796454', INK = '#293236', SUB = '#6e6256', WET = '#456f6d';
const out = [];
const a = (s) => out.push(s);
const n = (v) => +v.toFixed(2);
const rect = (x1, y1, x2, y2, fill, stroke = 'none', sw = 1, rx = 0, extra = '') =>
  a(`<rect x="${n(Math.min(x1, x2))}" y="${n(Math.min(y1, y2))}" width="${n(Math.abs(x2 - x1))}" height="${n(Math.abs(y2 - y1))}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`);
const line = (x1, y1, x2, y2, stroke, sw = 1, extra = '') =>
  a(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`);
const circ = (cx, cy, r, fill, stroke = 'none', sw = 1, extra = '') =>
  a(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`);
const text = (x, y, s, size = 14, fill = INK, weight = 400, anchor = 'middle', extra = '') =>
  a(`<text x="${n(x)}" y="${n(y)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${extra}>${s}</text>`);
const poly = (pts, fill, stroke = 'none', sw = 1, extra = '') =>
  a(`<path d="M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L')} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`);
const m = (px) => (px / 100).toFixed(2);
const byType = (t) => items.filter((it) => it.type === t);
const item = (id) => items.find((it) => it.id === id);

const [FX1, , FX2] = site.floor;
// 外廓寬 = 東西外牆中心線距離；深度沿用原始平面與模型標題的 11.60 m（南北外牆中心線 125–1280 為 11.55、含陽台北牆外凸為 11.62）
const OUT_W = (FX2 - FX1) / 100, OUT_D = 11.6;
const AREA = OUT_W * OUT_D, PING = AREA / 3.30579;
const W_IN = FX2 + 65, H_IN = 1555;

a(`<svg xmlns="http://www.w3.org/2000/svg" width="${W_IN + 80}" height="${H_IN + 50}" viewBox="0 0 ${W_IN + 80} ${H_IN + 50}">`);
a(`<rect x="0" y="0" width="${W_IN + 80}" height="${H_IN + 50}" fill="#fbfaf7"/>`);
a('<g transform="translate(40,30)" id="layout-v5">');
a(`<defs>
<pattern id="woodgrain" width="42" height="42" patternUnits="userSpaceOnUse"><line x1="0" y1="15" x2="42" y2="15" stroke="#ddc7a8" stroke-width="1" opacity=".25"/><line x1="15" y1="0" x2="15" y2="42" stroke="#d4bda6" stroke-width=".6" opacity=".16"/></pattern>
<pattern id="structural" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#53605f"/><line x1="0" y1="0" x2="0" y2="14" stroke="#788280" stroke-width="3" opacity=".47"/></pattern>
<pattern id="tile" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="none" stroke="#cbd9d5" stroke-width="1"/></pattern>
<pattern id="slat" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#6b5442"/><line x1="0" y1="0" x2="0" y2="4" stroke="#3e3027" stroke-width="1.4"/></pattern>
<marker id="arw" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8" fill="none" stroke="#69877a" stroke-width="1.6"/></marker>
</defs>`);

/* ---------- 標題 ---------- */
text(70, 48, '嵐・悠・羊駝｜住處平面配置', 30, INK, 700, 'start');
text(70, 80, `空間尺度 V5  ·  外廓 ${OUT_W.toFixed(2)} × ${OUT_D.toFixed(2)} m  ·  約 ${PING.toFixed(1)} 坪  ·  由 3D 模型資料（layout.ts）產生`, 15, '#777b77', 400, 'start');

/* ---------- 地坪 ---------- */
const sp = Object.fromEntries(spaces.map((s) => [s.id, s.rect]));
rect(70, 125, FX2, 1280, '#eee7dc');
rect(70, 125, 490, 1280, '#e6e6df');
rect(490, 125, FX2, 910, '#f1e7da');
rect(70, 125, FX2, 1280, 'url(#woodgrain)');
rect(70, 125, 490, 1280, '#e6e6df', 'none', 1, 0, 'opacity=".55"');
const FLOOR_FILL = { tileDark: '#dfe8e6', tileLight: '#e2e9e0', wetFloor: '#cfdedd', stone: '#cfe1e0' };
for (const f of floorZones) {
  const [x1, y1, x2, y2] = f.rect;
  const entry = f.id.startsWith('entry');
  rect(x1, y1, x2, y2, entry ? '#fff2bd' : FLOOR_FILL[f.material]);
  if (!entry && f.material !== 'tileLight') rect(x1, y1, x2, y2, 'url(#tile)');
}
// 實牆量體
for (const [x1, y1, x2, y2] of solidBlocks) rect(x1, y1, x2, y2, 'url(#structural)', WALL, 1);
{
  const [x1, y1, x2, y2] = solidBlocks[0];
  text((x1 + x2) / 2, (y1 + y2) / 2 - 4, '實牆', 20, '#f5f6f2', 700);
  text((x1 + x2) / 2, (y1 + y2) / 2 + 20, '不可使用', 14, '#e1e5e0');
}

/* ---------- 地毯（家具底下） ---------- */
for (const it of byType('rug')) {
  const [x1, y1, x2, y2] = it.rect;
  rect(x1, y1, x2, y2, '#dbd4ca', 'none', 1, 6);
  if (it.inner) rect(...it.inner, '#e9e3d8', 'none', 1, 4);
}

/* ---------- 牆體與開口 ---------- */
const openingWall = {};
const winList = [];
for (const w of walls) {
  const hor = w.a[1] === w.b[1], c = hor ? w.a[1] : w.a[0];
  const s0 = Math.min(hor ? w.a[0] : w.a[1], hor ? w.b[0] : w.b[1]) - w.t / 2;
  const e0 = Math.max(hor ? w.a[0] : w.a[1], hor ? w.b[0] : w.b[1]) + w.t / 2;
  const seg = (s, e) => (hor ? line(s, c, e, c, WALL, w.t, 'stroke-linecap="butt"') : line(c, s, c, e, WALL, w.t, 'stroke-linecap="butt"'));
  let cur = s0;
  for (const o of [...(w.openings ?? [])].sort((p, q) => p.s - q.s)) {
    openingWall[o.id] = { w, hor, c, o };
    if (o.s > cur) seg(cur, o.s);
    if (o.kind !== 'door') winList.push({ hor, c, t: w.t, o });
    cur = o.e;
  }
  if (e0 > cur) seg(cur, e0);
}
for (const { hor, c, t, o } of winList) {
  if (o.kind === 'window') {
    if (hor) { rect(o.s, c - t / 2, o.e, c + t / 2, '#e4eff2', '#5f8d99', 1.2); line(o.s, c, o.e, c, '#5f8d99', 1); }
    else { rect(c - t / 2, o.s, c + t / 2, o.e, '#e4eff2', '#5f8d99', 1.2); line(c, o.s, c, o.e, '#5f8d99', 1); }
  } else if (hor) rect(o.s, c - 3, o.e, c + 3, '#c9d4d2', '#6d7f7c', 1);
  else rect(c - 3, o.s, c + 3, o.e, '#c9d4d2', '#6d7f7c', 1);
}

/* ---------- 窗簾盒（天花，虛線）與布簾 ---------- */
const CX = (FX1 + FX2) / 2, CY = (125 + 1280) / 2;
/** 外牆窗：室內側牆面座標與往室內的方向 */
const inner = (id) => {
  const { hor, c, w } = openingWall[id];
  const σ = (hor ? CY - c : CX - c) > 0 ? 1 : -1;
  return { hor, ci: c + (σ * w.t) / 2, σ };
};
for (const ws of windowSpecs) {
  if (!ws.curtainBox) continue;
  const { hor, ci, σ } = inner(ws.opening), { from, to } = ws.curtainBox, d = ci + σ * CURTAIN_BOX.depth;
  const dash = 'stroke-dasharray="6 4"';
  if (hor) { line(from, d, to, d, '#8a8f8c', 1.2, dash); line(from, ci, from, d, '#8a8f8c', 1.2, dash); line(to, ci, to, d, '#8a8f8c', 1.2, dash); }
  else { line(d, from, d, to, '#8a8f8c', 1.2, dash); line(ci, from, d, from, '#8a8f8c', 1.2, dash); line(ci, to, d, to, '#8a8f8c', 1.2, dash); }
}
for (const it of byType('curtains')) {
  const ws = windowSpecs.find((s) => s.opening === it.window);
  const { hor, ci, σ } = inner(it.window), [from, to] = it.span ?? [ws.curtainBox.from + 2, ws.curtainBox.to - 2];
  const k = ci + σ * CURTAIN_BOX.track, pts = [];
  for (let s = from, i = 0; s <= to + 0.01; s += 3, i++) pts.push(hor ? [s, k + (i % 2 ? 2.5 : -2.5)] : [k + (i % 2 ? 2.5 : -2.5), s]);
  a(`<polyline points="${pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="none" stroke="#b39468" stroke-width="1.3"/>`);
}

/* ---------- 門 ---------- */
for (const d of doors) {
  const ow = openingWall[d.opening];
  if (!ow) continue;
  const { hor, c, w, o } = ow, width = o.e - o.s;
  if (d.kind === 'swing') {
    const hs = d.hinge === 'start' ? o.s : o.e, os = d.hinge === 'start' ? o.e : o.s;
    const dir = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[d.swing];
    const H = hor ? [hs, c] : [c, hs], E = hor ? [os, c] : [c, os], L = [H[0] + dir[0] * width, H[1] + dir[1] * width];
    const da = Math.atan2(E[1] - H[1], E[0] - H[0]) - Math.atan2(L[1] - H[1], L[0] - H[0]);
    const sweep = Math.atan2(Math.sin(da), Math.cos(da)) > 0 ? 1 : 0;
    line(H[0], H[1], L[0], L[1], WALL, 3);
    a(`<path d="M${n(L[0])} ${n(L[1])} A${width} ${width} 0 0 ${sweep} ${n(E[0])} ${n(E[1])}" fill="none" stroke="#727b77" stroke-width="1.5"/>`);
  } else if (d.kind === 'slide') {
    // 外掛拉門：關閉位置實線、全開位置虛線，箭頭為開啟方向
    const σ = d.side === 'W' || d.side === 'N' ? -1 : 1, f0 = c + σ * (w.t / 2 + d.gap), f1 = f0 + σ * d.leafT;
    const s0 = o.s - d.overlap, e0 = o.e + d.overlap, mv = d.slideTo === 'start' ? -d.travel : d.travel;
    const R = (s, e, fill, stroke, extra = '') => (hor ? rect(s, f0, e, f1, fill, stroke, 1.2, 0, extra) : rect(f0, s, f1, e, fill, stroke, 1.2, 0, extra));
    R(s0, e0, '#a88466', '#76543c');
    R(s0 + mv, e0 + mv, 'none', '#a88466', 'stroke-dasharray="4 3"');
    const ax = f1 + σ * 6, m0 = (s0 + e0) / 2 + mv * 0.15, m1 = (s0 + e0) / 2 + mv * 0.55;
    hor ? line(m0, ax, m1, ax, '#76543c', 1.4, 'marker-end="url(#arw)"') : line(ax, m0, ax, m1, '#76543c', 1.4, 'marker-end="url(#arw)"');
    text(hor ? (s0 + e0) / 2 : ax + σ * 16, hor ? ax + σ * 16 : (s0 + e0) / 2, '拉門', 12, '#76543c', 700, 'middle',
      hor ? '' : `transform="rotate(-90,${n(ax + σ * 16)},${n((s0 + e0) / 2)})"`);
  } else if (d.kind === 'slideGlass') {
    // 陽台落地拉門：固定片＋活動片（關閉位置）
    const y = d.wallY, len = d.active[1] - d.active[0];
    rect(d.fixed[0], y - 2, d.fixed[1], y + 2, '#cfe3e8', '#5f8d99', 1);
    rect(d.trackEnd - len, y + 3, d.trackEnd, y + 7, '#cfe3e8', '#5f8d99', 1);
  }
}

/* ---------- 家具與設備 ---------- */
const shelfLines = (x1, y1, x2, y2, along, k) => {
  if (along === 'y') for (let i = 1; i < k; i++) { const y = y1 + ((y2 - y1) * i) / k; line(x1 + 3, y, x2 - 3, y, '#c8ab89', 1); }
  else for (let i = 1; i < k; i++) { const x = x1 + ((x2 - x1) * i) / k; line(x, y1 + 3, x, y2 - 3, '#c8ab89', 1); }
};
const LONG = (r) => (Math.abs(r[2] - r[0]) >= Math.abs(r[3] - r[1]) ? 'x' : 'y');

for (const it of byType('slatWall')) rect(...it.rect, 'url(#slat)');
for (const it of byType('headboardPanel')) rect(...it.rect, '#5b4636');
for (const it of byType('bed')) {
  const [x1, y1, x2, y2] = it.rect, hb = it.headboard?.t ?? 0, top = y1 + hb;
  if (hb) rect(x1 - 2, y1, x2 + 2, top, '#5b4636');
  rect(x1, top, x2, y2, '#d5c1af', WOOD_LINE, 1.3, 6);
  rect(x1 + 4, top + 4, x2 - 4, y2 - 4, '#f7f4ee', '#b29f93', 1, 5);
  // 每側兩顆睡枕平疊（69 × 41），信封口朝床中間
  const W = x2 - x1, cx = (x1 + x2) / 2;
  for (const s of [-1, 1]) {
    const px = cx + s * (W / 4 + 2.5);
    rect(px - 34.5, top + 3, px + 34.5, top + 44, '#fffefa', '#d4cabf', 1, 9);
    rect(px - 32, top + 6, px + 32, top + 40, 'none', '#e2dbd1', 0.8, 8);
  }
  line(x1 + 3, top + 45, x2 - 3, top + 45, '#c9c3b5', 1);          // 被子往回折
  rect(x1, y2 - 72, x2, y2 - 18, '#8d7a6b', 'none', 1, 2, 'opacity=".55"'); // 床尾巾
}
for (const it of byType('nightstand')) { rect(...it.rect, '#a07a5c', WOOD_LINE, 1, 3); }
for (const it of byType('wallLamp')) { line(...it.at, ...it.head, '#3a3f40', 1.2); circ(...it.head, 5.4, '#e9dfcc', '#3a3f40', 1); }
for (const it of byType('shelf')) {
  const [x1, y1, x2, y2] = it.rect;
  rect(x1, y1, x2, y2, WOOD, WOOD_LINE, 1, 2);
  const along = LONG(it.rect), len = along === 'x' ? x2 - x1 : y2 - y1;
  shelfLines(x1, y1, x2, y2, along, Math.max(2, Math.round(len / 80)));
}
for (const it of byType('cabinet')) {
  const [x1, y1, x2, y2] = it.rect;
  rect(x1, y1, x2, y2, it.id.startsWith('display') ? '#9d7a5e' : WOOD, WOOD_LINE, 1.2, 2);
  // 正面門片分割
  for (const f of it.fronts) {
    if (f.kind === 'panel') continue;
    for (let i = 1; i < f.n; i++) {
      const p = f.from + ((f.to - f.from) * i) / f.n;
      if (it.front === 'W' || it.front === 'E') line(x1 + 2, p, x2 - 2, p, '#c8ab89', 1);
      else line(p, y1 + 2, p, y2 - 2, '#c8ab89', 1);
    }
  }
}
for (const it of byType('bathtub')) {
  rect(...it.surround, '#c3cfcc', '#8fa29e', 1);
  const [x1, y1, x2, y2] = it.rect;
  rect(x1, y1, x2, y2, '#f7faf8', '#78908c', 1.3, 24);
  rect(x1 + 10, y1 + 9, x2 - 10, y2 - 9, '#d4e5e7', '#a1bec2', 1, 20);
  circ(it.foot === 'W' ? x1 + 18 : x2 - 18, (y1 + y2) / 2, 3.5, '#8d9a97');
}
for (const it of byType('showerHead')) { line(...it.from, ...it.head, '#5b6461', 1.5); rect(it.head[0] - 13, it.head[1] - 13, it.head[0] + 13, it.head[1] + 13, 'none', '#779996', 1.4, 2); }
for (const it of byType('linearDrain')) rect(...it.rect, '#8d9a97');
for (const it of byType('glassScreen')) { const [x1, y1, x2, y2] = it.rect; LONG(it.rect) === 'x' ? line(x1, (y1 + y2) / 2, x2, (y1 + y2) / 2, '#5f8d99', 3) : line((x1 + x2) / 2, y1, (x1 + x2) / 2, y2, '#5f8d99', 3); }
for (const it of byType('wallShelf')) rect(...it.rect, '#5b6461');
for (const it of byType('toilet')) {
  rect(...it.tank, it.tankMaterial === 'walnut' ? '#a07a5c' : '#c3cfcc', '#8a9896', 1, 2);
  const [x1, y1, x2, y2] = it.bowl;
  rect(x1, y1, x2, y2, '#fafaf6', '#8a9896', 1.2, Math.min(x2 - x1, y2 - y1) / 2);
}
for (const it of byType('vanity')) {
  rect(...it.rect, '#a88466', '#76543c', 1.2, 3);
  const [x1, y1, x2, y2] = it.basin;
  a(`<ellipse cx="${n((x1 + x2) / 2)}" cy="${n((y1 + y2) / 2)}" rx="${n((x2 - x1) / 2)}" ry="${n((y2 - y1) / 2)}" fill="#f9fbfa" stroke="#8a9c97" stroke-width="1"/>`);
}
for (const it of byType('kitchenRun')) {
  rect(...it.rect, '#866149', WOOD_LINE, 1.2, 3);
  rect(...it.sink, '#e2ebe9', '#666', 1, 5);
  const [hx1, hy1, hx2, hy2] = it.hob;
  rect(hx1, hy1, hx2, hy2, '#2b2f2e', 'none', 1, 3);
  circ(hx1 + (hx2 - hx1) * 0.28, (hy1 + hy2) / 2, 7, '#4c5250'); circ(hx1 + (hx2 - hx1) * 0.72, (hy1 + hy2) / 2, 7, '#4c5250');
  rect(...it.hoodBox, 'none', '#6d6258', 1, 0, 'stroke-dasharray="5 4"');
}
for (const it of byType('fridge')) { rect(...it.rect, '#d9dcdc', '#7d8584', 1.2, 2); text((it.rect[0] + it.rect[2]) / 2, (it.rect[1] + it.rect[3]) / 2 + 4, '冰箱', 11, '#4f5756', 700); }
for (const it of byType('island')) rect(...it.rect, '#e6ddcf', WOOD_LINE, 1.3, 6);
for (const it of byType('barStool')) circ(...it.at, 20, '#b79578', WOOD_LINE, 1);
for (const it of byType('desk')) rect(...it.rect, '#be9470', WOOD_LINE, 1.3, 3);
for (const it of byType('officeChair')) { const [x, y] = it.at; circ(x, y, 27, 'none', '#9aa09d', 1, 'stroke-dasharray="3 3"'); rect(x - 25, y - 22, x + 25, y + 22, '#3d3f3e', '#262828', 1, 10); }
for (const it of byType('monitor')) { const [x, y] = it.at; rect(x - 31, y - 1, x + 31, y + 1.5, '#3a3f40'); rect(x - 14, y - 11, x + 14, y + 6, 'none', '#8e9291', 0.8); rect(x - 14, y - 52, x + 14, y - 41, '#e9e9e7', '#a3a6a5', 0.8, 2); }
for (const it of byType('deskLamp')) circ(...it.at, 6.5, '#2f3331');
for (const it of byType('sofaL')) {
  const [ox, oy, ex, ey] = it.rect, D = 92, BK = 12, ARM = 24, FR = 34, zEnd = ey - oy - FR, zMid = (ARM + zEnd) / 2;
  poly([[ox, oy], [ox + D, oy], [ox + D, ey - D], [ex, ey - D], [ex, ey], [ox, ey]], '#c6ad98', WOOD_LINE, 1.3);
  rect(ox, oy, ox + BK, ey, '#b39880'); rect(ox, ey - BK, ex, ey, '#b39880');
  rect(ox + BK, oy, ox + D, oy + ARM, '#b39880'); rect(ex - ARM, ey - D, ex, ey - BK, '#b39880');
  // 椅背墊（長邊 3、短邊 2）與坐墊（長邊 2、短邊 1）
  for (let i = 0; i < 3; i++) rect(ox + BK, oy + ARM + ((zEnd - ARM) * i) / 3, ox + FR, oy + ARM + ((zEnd - ARM) * (i + 1)) / 3, '#e5d7c9', '#c9b5a2', 0.8, 4);
  for (let i = 0; i < 2; i++) rect(ox + FR + ((ex - ARM - ox - FR) * i) / 2, oy + zEnd, ox + FR + ((ex - ARM - ox - FR) * (i + 1)) / 2, ey - BK, '#e5d7c9', '#c9b5a2', 0.8, 4);
  rect(ox + FR, oy + ARM, ox + D, oy + zMid, '#f1e7de', '#d6c6b5', 1, 6);
  rect(ox + FR, oy + zMid, ox + D, oy + zEnd, '#f1e7de', '#d6c6b5', 1, 6);
  rect(ox + D, ey - D, ex - ARM, oy + zEnd, '#f1e7de', '#d6c6b5', 1, 6);
}
for (const it of byType('coffeeTable')) { circ(...it.at, it.r * 100, '#e8dfd0', '#9e8a73', 1.2); circ(...it.at, 20, 'none', '#c2b39f', 1); }
for (const it of byType('armchair')) {
  const [x, y] = it.at, [fx, fy] = it.faceTo, ang = (Math.atan2(fy - y, fx - x) * 180) / Math.PI - 90;
  a(`<g transform="translate(${n(x)},${n(y)}) rotate(${n(ang)})"><rect x="-41" y="-34" width="82" height="67" rx="6" fill="#b07a5a" stroke="${WOOD_LINE}" stroke-width="1.2"/>` +
    `<rect x="-41" y="-34" width="82" height="12" rx="4" fill="#8a5a40"/><rect x="-41" y="-34" width="12" height="67" rx="3" fill="#7a5a43"/><rect x="29" y="-34" width="12" height="67" rx="3" fill="#7a5a43"/></g>`);
}
for (const it of byType('floorLamp')) { circ(...it.shade, 15, '#f4e4c8', '#a08060', 1.2); line(it.at[0] - 25, it.at[1], it.at[0] + 25, it.at[1], '#6d5a48', 1.2); line(it.at[0], it.at[1] - 25, it.at[0], it.at[1] + 25, '#6d5a48', 1.2); }
for (const it of byType('tv')) rect(...it.rect, '#283235', '#283235', 1.5);
for (const it of byType('pendant')) circ(...it.at, 17, 'none', '#6d6258', 1.1, 'stroke-dasharray="4 3"');
for (const it of byType('plant')) { const [x, y] = it.at, r = it.kind === 'fiddleLeaf' ? 20 : 21; circ(x, y, r + 18, '#8d9c74', 'none', 1, 'opacity=".55"'); circ(x, y, r, '#c9bfae', '#7d7466', 1); circ(x, y, 6, '#6f7d58'); }
for (const it of byType('vase')) circ(...it.at, 8, '#f3f1ec', '#9b9a94', 1);
for (const it of byType('storageBox')) if (it.h0 === 0) rect(...it.rect, '#efede7', '#a5a29b', 1, 2);
for (const it of byType('art')) {
  const [x, y] = it.at, half = 26, horWall = it.facing === 'N' || it.facing === 'S';
  horWall ? rect(x - half, y - 1.5, x + half, y + 1.5, '#1f2223') : rect(x - 1.5, y - half, x + 1.5, y + half, '#1f2223');
}
for (const it of byType('sconce')) { const [x, y] = it.at; rect(x, y - 6, x + 5, y + 6, WALL); circ(x + 11, y, 6, '#ffd59a', '#c99a5b', 1.2); }
for (const it of byType('towelBar')) {
  const [x, y] = it.at, horWall = it.facing === 'N' || it.facing === 'S', h = it.len / 2;
  horWall ? line(x - h, y, x + h, y, '#3a3f40', 2.2) : line(x, y - h, x, y + h, '#3a3f40', 2.2);
}

/* ---------- 空間名稱與尺寸（牆中心線） ---------- */
const dims = (id) => { const [x1, y1, x2, y2] = sp[id]; return `${m(x2 - x1)} × ${m(y2 - y1)} m`; };
const clear = (a1, a2) => m(a2 - a1);
const LABELS = [
  ['mbath', 335, 262, '主衛浴', 20, true], ['mbed', 280, 530, '主臥套房', 25, true], ['study', 303, 846, '書房', 25, true],
  ['guest', 250, 1252, '客房', 25, true], ['bath', 718, 1004, '公用衛浴', 20, true], ['storage', 690, 1185, '儲藏室', 19, true],
  ['balcony', 915, 208, '小陽台', 19, true], ['entry', 875, 1247, '玄關', 20, false], ['kitchen', 700, 238, '廚房＋中島餐桌', 22, false],
  ['living', 930, 525, '客廳', 28, false],
];
for (const [id, x, y, name, size, withDims] of LABELS) {
  text(x, y, name, size, INK, 700);
  if (withDims) text(x, y + 19, dims(id), 12.5, SUB);
}
text(185, 236, '濕區', 14, '#345b5a', 700); text(185, 254, '浴缸＋淋浴', 11.5, WET);
text(410, 222, '乾區', 14, '#345b5a', 700);
text(690, 1090, '淋浴', 15, WET);
{
  const isl = item('island').rect;
  text((isl[0] + isl[2]) / 2, isl[1] + 28, `中島 ${m(isl[2] - isl[0])} × ${m(isl[3] - isl[1])} m`, 12.5, SUB);
}
text(813, 198, '食品櫃', 11, '#f3e7d6', 700, 'middle', 'transform="rotate(90,813,198)"');
text(455, 1155, '衣櫃', 13, '#f3e7d6', 700, 'middle', 'transform="rotate(90,455,1155)"');
text(455, 427, '衣櫃', 13, '#f3e7d6', 700, 'middle', 'transform="rotate(90,455,427)"');
text(1035, 1145, '鞋櫃', 11, '#f3e7d6', 700);
text(1018, 950, '展示櫃', 11, '#f3e7d6', 700);
text(1059, 625, '電視櫃', 11, '#f3e7d6', 700, 'middle', 'transform="rotate(90,1059,625)"');
text(1040, 860, '書櫃', 11, '#f3e7d6', 700, 'middle', 'transform="rotate(90,1071,860)"');
text(130, 725, '矮書櫃', 11, '#695a4d', 400, 'middle', 'transform="rotate(90,130,725)"');
text(303, 893, `書桌對面書櫃 ${m(item('study-shelf').rect[2] - item('study-shelf').rect[0])} m`, 12, '#695a4d');
// 走廊淨寬：牆面到牆面（客房前走廊 x490 牆面 495.5 到公衛牆面；短走廊公衛牆面到實牆）
{
  const xg = walls.find((w) => w.id === 'x600'), xs = walls.find((w) => w.id === 'x775'), xh = walls.find((w) => w.id === 'x490');
  const gW = clear(xh.a[0] + xh.t / 2, xg.a[0] - xg.t / 2), sW = clear(xs.a[0] + xs.t / 2, solidBlocks[0][0]);
  text(570, 1060, `客房前走廊  淨寬 ${gW} m`, 13, '#5b6361', 700, 'middle', 'transform="rotate(-90,570,1060)"');
  text(873, 1030, '短走廊', 16, '#5b6361', 700); text(873, 1050, `淨寬 ${sW} m`, 12, '#5b6361');
  const sofa = item('sofa').rect;
  text(725, 860, `L 型沙發：距書房牆 ${clear(xh.a[0] + xh.t / 2, sofa[0])} m`, 12.5, SUB);
}
text(540, 1162, '壁燈', 11, '#9a7440', 700);
// 動線：大門 → 玄關 → 短走廊 → 客廳
a('<path d="M1040 1238 L873 1238 L873 1090" fill="none" stroke="#69877a" stroke-width="2" stroke-dasharray="7 5"/>');
a('<path d="M873 1010 L873 930 L888 900" fill="none" stroke="#69877a" stroke-width="2" stroke-dasharray="7 5" marker-end="url(#arw)"/>');

/* ---------- 尺寸標註（牆中心線） ---------- */
const dc = '#617d7a';
line(70, 104, FX2, 104, dc, 1.4); line(70, 97, 70, 111, dc, 1.4); line(FX2, 97, FX2, 111, dc, 1.4);
rect((70 + FX2) / 2 - 95, 92, (70 + FX2) / 2 + 95, 114, '#fbfaf7');
text((70 + FX2) / 2, 109, `${OUT_W.toFixed(2)} m｜外廓寬度`, 17, '#386961', 700);
const yb = 1304;
line(70, yb, FX2, yb, '#7f918a', 1.2);
for (const x of [70, 490, 630, 805, FX2]) line(x, yb - 9, x, yb + 9, '#718581', 1.2);
for (const [x1, x2] of [[70, 490], [490, 630], [630, 805], [805, FX2]]) text((x1 + x2) / 2, yb + 18, `${m(x2 - x1)} m`, 13.5, '#5e7872', 700);
const xl = 22;
line(xl, 125, xl, 1280, dc, 1.4); line(xl - 7, 125, xl + 7, 125, dc, 1.4); line(xl - 7, 1280, xl + 7, 1280, dc, 1.4);
text(xl - 6, 702, `${OUT_D.toFixed(2)} m｜外廓深度`, 17, '#386961', 700, 'middle', `transform="rotate(-90,${xl - 6},702)"`);
const xr = 50, ys = [125, 300, 565, 940, 1280];
line(xr, 125, xr, 1280, '#a8b5af', 1);
for (const y of ys) line(xr - 8, y, xr + 8, y, '#718581', 1.2);
for (let i = 0; i + 1 < ys.length; i++) {
  const y = (ys[i] + ys[i + 1]) / 2;
  text(xr - 5, y, `${m(ys[i + 1] - ys[i])} m`, 13, '#65776f', 700, 'middle', `transform="rotate(-90,${xr - 5},${y})"`);
}

/* ---------- 圖例與備註 ---------- */
text(70, 1350, '右下角動線：大門 → 玄關 → 短走廊 → 客廳', 17, INK, 700, 'start');
const lx = 70, ly = 1378;
text(lx, ly + 15, '圖例：', 14, '#646a68', 400, 'start');
let x = lx + 58;
for (const [f, st, lab, dash] of [['#fff2bd', '#a7a9a3', '玄關'], ['url(#tile)', '#a7a9a3', '石材地坪'], ['url(#structural)', '#a7a9a3', '實牆'],
  ['#e4eff2', '#5f8d99', '窗'], ['none', '#8a8f8c', '窗簾盒（天花）', true], ['none', '#6d6258', '吊燈', true], ['#ffd59a', '#c99a5b', '壁燈']]) {
  if (f === 'url(#tile)') rect(x, ly, x + 20, ly + 20, '#dfe8e6', 'none');
  rect(x, ly, x + 20, ly + 20, f, st, 1.2, 2, dash ? 'stroke-dasharray="4 3"' : '');
  text(x + 28, ly + 15, lab, 14, '#555f5b', 400, 'start');
  x += 40 + 14.5 * [...lab].length;
}
const notes = [
  'V5 修訂（對照 3D 模型）：整棟加寬 50 cm（外廓 10.25 m）：客房前走廊 +30、短走廊 +20、客廳東半部 +50、陽台 +50；',
  '窗型與窗位定案、各房窗簾盒 25 cm；廚房改配置（冰箱 60 cm 在廚房牆西端、東側高櫃加深成食品櫃）；主臥書櫃改衣櫃；',
  '玄關鞋櫃內嵌實牆；主衛浴浴缸＋淋浴乾濕分離；家具依真實產品尺寸重做。',
  '室內門 80 cm（主臥 71 cm）、大門 90 cm、淨高 2.8 m；房間尺寸為牆中心線，走廊與沙發距離為牆面淨寬。',
];
notes.forEach((s, i) => text(70, 1430 + i * 20, s, 13.5, '#7b817d', 400, 'start'));
rect(70, 1508, FX2, 1546, '#edf2ed', '#c6d2c8', 1, 9);
text((70 + FX2) / 2, 1533, `外廓 ${OUT_W.toFixed(2)} × ${OUT_D.toFixed(2)} m：${AREA.toFixed(1)}㎡／約 ${PING.toFixed(1)} 坪（含陽台、牆體）  ·  創作場景配置草案，非施工圖`, 16, '#405e56', 500);

a('</g></svg>');
const svg = "<?xml version='1.0' encoding='UTF-8'?>\n" + out.join('\n');
const targets = process.argv.slice(2);
for (const p of targets.length ? targets : ['docs/嵐與悠_住宅尺寸配置_v5.svg']) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, svg, 'utf8');
  console.log(`已寫入 ${p}`);
}
