import * as THREE from 'three';
import type { House } from '../builders';
import { X, Z } from '../core/units';
import {
  BULKHEAD_H, CEILING_H, CURTAIN_BOX, DOWNLIGHT, coves, doors as doorDefs, floorZones, items, lighting, probeZones, site, solidBlocks,
  spaces, viewpoints, walls, windowSpecs, type Item, type Pt, type Rect, type Side,
} from '../data/layout';
import { SHOTS } from '../data/shots';

/*
 * 創作資料包（開發伺服器上開 ?nomerge&export 時執行）：
 *  02 Three.js 場景資料：房間、牆與開口、門、窗、實牆、地坪、每件物件（實際量到的 3D 外框）、燈、相機
 *  03 空間拓撲與固定物件：空間節點、門與開放邊界的連通、每個空間的固定物件／活動家具／陳設
 * 物件外框是從建好的場景量的（每件物件建構時已標上 userData.item），所以要在不合併靜態物件（?nomerge）時跑。
 * 檔案由 vite.config.ts 的開發用端點寫進 docs/creative-kit/。
 */

type V2 = [number, number];
type V3 = [number, number, number];
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const P = (p: Pt): V2 => [r3(X(p[0])), r3(Z(p[1]))];
const R = (r: Rect): [number, number, number, number] =>
  [r3(X(Math.min(r[0], r[2]))), r3(Z(Math.min(r[1], r[3]))), r3(X(Math.max(r[0], r[2]))), r3(Z(Math.max(r[1], r[3])))];
const px = (x: number, z: number): V2 => [x * 100 + 70, z * 100 + 125];
const YAW: Record<Side, number> = { S: 0, E: 90, N: 180, W: -90 };

const TYPE_NAME: Record<Item['type'], string> = {
  slatWall: '木格柵牆', headboardPanel: '床頭板', shelf: '開放書櫃', cabinet: '系統櫃', kitchenRun: '一字型廚具', island: '中島',
  wallShelf: '壁掛置物架', bed: '床', nightstand: '懸浮床頭櫃', rug: '地毯', curtains: '蛇形布簾', desk: '書桌', officeChair: '辦公椅',
  sofaL: 'L 型沙發', coffeeTable: '茶几', armchair: '單椅', barStool: '吧台椅', bathtub: '浴缸', bathSpout: '浴缸龍頭',
  showerValve: '淋浴恆溫面板', showerHead: '頂噴花灑', linearDrain: '線型排水溝', glassScreen: '淋浴玻璃隔屏', toilet: '壁掛馬桶',
  vanity: '洗手台', towelBar: '毛巾桿', towelRolls: '捲毛巾', paperHolder: '衛生紙架', tray: '托盤', bathAccessory: '衛浴小物',
  wallLamp: '床頭搖臂壁燈', deskLamp: '檯燈', floorLamp: '落地燈', pendant: '吊燈', sconce: '走廊壁燈', tv: '壁掛電視',
  monitor: '螢幕＋鍵盤滑鼠', fridge: '冰箱', plant: '盆栽', vase: '花瓶', storageBox: '收納箱', art: '掛畫',
};
const ID_NAME: Record<string, string> = {
  'mbed-wardrobe': '主臥衣櫃', 'guest-wardrobe': '客房衣櫃', 'kitchen-tall': '食品高櫃', 'tv-cabinet': '懸空電視櫃',
  'display-low': '展示矮櫃', 'shoe-cabinet': '玄關鞋櫃（內嵌實牆）', 'mbed-slat': '主臥床頭木格柵牆', 'tv-slat': '電視木格柵牆',
  'study-low-shelf': '書房矮書櫃', 'study-shelf': '書房書牆', 'display-shelf': '客廳展示書櫃', 'storage-shelf': '儲藏室層架',
};
const SUB_NAME: Record<string, string> = { fiddleLeaf: '琴葉榕', olive: '橄欖樹', pumpBottle: '按壓瓶', tumbler: '漱口杯', succulent: '多肉盆栽', candle: '蠟燭' };
/** 固定物件：建築內建、系統櫃與木作、衛浴設備、燈具、電器；其餘為活動家具或陳設 */
const FIXED = new Set<Item['type']>(['slatWall', 'headboardPanel', 'shelf', 'cabinet', 'kitchenRun', 'island', 'wallShelf', 'nightstand', 'curtains',
  'bathtub', 'bathSpout', 'showerValve', 'showerHead', 'linearDrain', 'glassScreen', 'toilet', 'vanity', 'towelBar', 'paperHolder',
  'wallLamp', 'pendant', 'sconce', 'tv', 'fridge']);
const DECOR = new Set<Item['type']>(['towelRolls', 'tray', 'bathAccessory', 'plant', 'vase', 'storageBox', 'art']);
const CATEGORY_NAME = { fixed: '固定物件', furniture: '活動家具', decor: '陳設' } as const;
type Category = keyof typeof CATEGORY_NAME;
const category = (t: Item['type']): Category => (FIXED.has(t) ? 'fixed' : DECOR.has(t) ? 'decor' : 'furniture');
const nameOf = (it: Item) => ID_NAME[it.id] ?? ('kind' in it && SUB_NAME[it.kind] ? SUB_NAME[it.kind] : TYPE_NAME[it.type]);

/* ---------- 空間判斷（平面 px） ---------- */
const SP = spaces.map((s) => ({ ...s, area: (s.rect[2] - s.rect[0]) * (s.rect[3] - s.rect[1]) }));
const SPACE_KIND: Record<string, string> = { mbath: 'bathroom', bath: 'bathroom', balcony: 'outdoor', 'hall-guest': 'corridor', 'hall-short': 'corridor', entry: 'entry', storage: 'storage' };
/** 點所在的空間（重疊時取小的）；不在任何空間內就取最近的（exclude 排除，例如門的另一側） */
function roomAt(x: number, y: number, exclude?: string): string {
  const inside = SP.filter((s) => s.id !== exclude && x >= s.rect[0] && x <= s.rect[2] && y >= s.rect[1] && y <= s.rect[3]).sort((a, b) => a.area - b.area);
  if (inside.length) return inside[0].id;
  const [fx1, fy1, fx2, fy2] = site.floor;
  if (x < fx1 || x > fx2 || y < fy1 || y > fy2) return 'outside';
  // 開放式客餐廚裡沒有被「空間」框到的地方（中島東側、陽台拉門前到客廳窗）只算廚房或客廳
  const great = probeZones.find((z) => z.id === 'great')!.rect;
  const pool = x >= great[0] && x <= great[2] && y >= great[1] && y <= great[3] ? SP.filter((s) => s.id === 'kitchen' || s.id === 'living') : SP;
  let best = pool[0].id, bd = Infinity;
  for (const s of pool) {
    if (s.id === exclude) continue;
    const d = Math.hypot(Math.max(s.rect[0] - x, 0, x - s.rect[2]), Math.max(s.rect[1] - y, 0, y - s.rect[3]));
    if (d < bd) { bd = d; best = s.id; }
  }
  return best;
}
const NAME: Record<string, string> = { ...Object.fromEntries(spaces.map((s) => [s.id, s.name])), outside: '戶外／公共走道' };

/* ---------- 牆 ---------- */
const WALLS = walls.map((w) => {
  const hor = w.a[1] === w.b[1], c = hor ? w.a[1] : w.a[0];
  const s = Math.min(hor ? w.a[0] : w.a[1], hor ? w.b[0] : w.b[1]), e = Math.max(hor ? w.a[0] : w.a[1], hor ? w.b[0] : w.b[1]);
  const box: Rect = hor ? [s - w.t / 2, c - w.t / 2, e + w.t / 2, c + w.t / 2] : [c - w.t / 2, s - w.t / 2, c + w.t / 2, e + w.t / 2];
  return { w, hor, c, s, e, box };
});
const covered = (x: number, y: number) =>
  WALLS.some(({ box }) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) ||
  solidBlocks.some((b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]);
function openingInfo(id: string) {
  for (const W of WALLS) {
    const o = W.w.openings?.find((q) => q.id === id);
    if (o) return { W, o };
  }
  return undefined;
}
/** 開口兩側各是哪個空間（離牆中心線 t/2 + 8 px 取樣） */
function sidesOf(id: string): [string, string] {
  const { W, o } = openingInfo(id)!, m = (o.s + o.e) / 2, d = W.w.t / 2 + 8;
  const a = W.hor ? roomAt(m, W.c - d) : roomAt(W.c - d, m);
  return [a, W.hor ? roomAt(m, W.c + d, a) : roomAt(W.c + d, m, a)];
}

/* ---------- 量測物件外框 ---------- */
function measure(house: House) {
  const prev = house.build.curtains.map((c) => c.t);
  for (const c of house.build.curtains) c.set(1);   // 窗簾外框以全拉上計
  house.build.root.updateMatrixWorld(true);
  const boxes = new Map<string, THREE.Box3>(), b = new THREE.Box3();
  for (const o of house.build.root.children) {
    const id = o.userData.item as string | undefined;
    if (!id) continue;
    b.setFromObject(o);
    if (b.isEmpty()) continue;
    const cur = boxes.get(id);
    if (cur) cur.union(b);
    else boxes.set(id, b.clone());
  }
  house.build.curtains.forEach((c, i) => c.set(prev[i]));
  return boxes;
}

/* ---------- 物件參數（平面 px → 公尺） ---------- */
const PT_KEYS = new Set(['at', 'head', 'from', 'faceTo', 'shade']);
const RECT_KEYS = new Set(['rect', 'inner', 'surround', 'tank', 'bowl', 'basin', 'mirror', 'sink', 'hob', 'hood', 'hoodBox']);
const DROP = new Set(['id', 'type', 'fronts', 'backsplash', 'towels', 'seed']);
function params(it: Item): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(it)) {
    if (DROP.has(k)) continue;
    if (PT_KEYS.has(k) && Array.isArray(v)) out[k] = P(v as unknown as Pt);
    else if (RECT_KEYS.has(k) && Array.isArray(v)) out[k] = R(v as unknown as Rect);
    else if (k === 'len' && typeof v === 'number') out.lenM = r3(v / 100);
    else if (k === 'led' && v && typeof v === 'object') out.led = { rect: R((v as { rect: Rect }).rect), h: (v as { h: unknown }).h };
    else if (k === 'headboard' && v && typeof v === 'object') out.headboard = { depthM: r3((v as { t: number }).t / 100), h: (v as { h: number }).h };
    else if ((k === 'hand' || k === 'faucet') && v && typeof v === 'object') out[k] = { ...(v as object), at: P((v as { at: Pt }).at) };
    else if (k === 'span' || k === 'window') continue;
    else out[k] = v;
  }
  if ('fronts' in it) out.frontCount = it.fronts.reduce((n, f) => n + f.n * (f.rows ?? 1), 0);
  return out;
}

export async function exportKit(house: House): Promise<void> {
  const boxes = measure(house);
  const doorCtl = Object.fromEntries(house.doors.list.map((d) => [d.id, d]));

  /* ----- 物件 ----- */
  const objects = items.map((it) => {
    const bx = boxes.get(it.id), c = new THREE.Vector3(), s = new THREE.Vector3();
    bx?.getCenter(c);
    bx?.getSize(s);
    const [cx, cy] = px(c.x, c.z);
    let yaw: number | undefined;
    if ('faceTo' in it) yaw = (Math.atan2(X(it.faceTo[0]) - X(it.at[0]), Z(it.faceTo[1]) - Z(it.at[1])) * 180) / Math.PI;
    else if ('facing' in it) yaw = YAW[it.facing];
    else if ('front' in it) yaw = YAW[it.front];
    let curtain: Record<string, unknown> | undefined;
    if (it.type === 'curtains') {
      const ws = windowSpecs.find((w) => w.opening === it.window)!, { W } = openingInfo(it.window)!, span = it.span ?? [ws.curtainBox!.from + 2, ws.curtainBox!.to - 2];
      const k = W.c + (W.hor ? (W.c < (125 + 1280) / 2 ? 1 : -1) : (W.c < (70 + 1095) / 2 ? 1 : -1)) * (W.w.t / 2 + CURTAIN_BOX.track);
      curtain = { window: it.window, track: W.hor ? [P([span[0], k]), P([span[1], k])] : [P([k, span[0]]), P([k, span[1]])], stackSides: it.sides };
    }
    return {
      id: it.id, type: it.type, name: nameOf(it), category: category(it.type), room: bx ? roomAt(cx, cy) : null,
      bbox: bx ? { min: [r3(bx.min.x), r3(bx.min.y), r3(bx.min.z)] as V3, max: [r3(bx.max.x), r3(bx.max.y), r3(bx.max.z)] as V3 } : null,
      center: bx ? ([r3(c.x), r3(c.y), r3(c.z)] as V3) : null, size: bx ? ([r3(s.x), r3(s.y), r3(s.z)] as V3) : null,
      yawDeg: yaw === undefined ? null : r3(yaw), ...(curtain ? { curtain } : {}), params: params(it),
    };
  });

  /* ----- 牆、門、窗 ----- */
  const wallOut = WALLS.map(({ w, hor, c }) => ({
    id: w.id, exterior: w.id.startsWith('ext'), start: P(w.a), end: P(w.b), thicknessM: r3(w.t / 100), height: CEILING_H,
    openings: (w.openings ?? []).map((o) => ({
      id: o.id, kind: o.kind, span: hor ? [P([o.s, c]), P([o.e, c])] : [P([c, o.s]), P([c, o.e])], widthM: r3((o.e - o.s) / 100), sill: o.bot, head: o.top,
    })),
  }));
  const doorOut = doorDefs.map((d) => {
    const { W, o } = openingInfo(d.opening)!, [a, b] = sidesOf(d.opening), ctl = doorCtl[d.id];
    const base = { id: d.id, label: d.label, kind: d.kind, opening: d.opening, wall: W.w.id, widthM: r3((o.e - o.s) / 100), head: o.top, connects: [a, b] };
    if (d.kind === 'swing') {
      const hp = d.hinge === 'start' ? o.s : o.e;
      return { ...base, hinge: W.hor ? P([hp, W.c]) : P([W.c, hp]), swingToward: d.swing, leafThicknessM: d.leafT / 100, material: d.material, maxOpenDeg: ctl?.maxDeg ?? 90, openStopBy: ctl?.limitedBy ?? null };
    }
    if (d.kind === 'slide') return { ...base, leafSide: d.side, slidesToward: d.slideTo, travelM: d.travel / 100, leafThicknessM: d.leafT / 100 };
    return { ...base, fixedPanel: [P([d.fixed[0], d.wallY]), P([d.fixed[1], d.wallY])], activePanelOpen: [P([d.active[0], d.wallY]), P([d.active[1], d.wallY])], height: d.h };
  });
  const windowOut = windowSpecs.map((ws) => {
    const { W, o } = openingInfo(ws.opening)!, [a, b] = sidesOf(ws.opening), room = a === 'outside' ? b : a;
    return {
      id: ws.opening, wall: W.w.id, room, type: ws.type, frosted: !!ws.frosted, sillFinish: ws.sill, sill: o.bot, head: o.top,
      span: W.hor ? [P([o.s, W.c]), P([o.e, W.c])] : [P([W.c, o.s]), P([W.c, o.e])], widthM: r3((o.e - o.s) / 100), heightM: r3(o.top - o.bot),
      operableAbove: ws.splitH ?? null, curtainBox: ws.curtainBox ? { depthM: CURTAIN_BOX.depth / 100, bottom: CURTAIN_BOX.h0, along: [ws.curtainBox.from, ws.curtainBox.to].map((v) => r3(W.hor ? X(v) : Z(v))) } : null,
    };
  });
  const rails = WALLS.flatMap(({ w, hor, c }) => (w.openings ?? []).filter((o) => o.kind === 'rail').map((o) => ({
    id: o.id, wall: w.id, span: hor ? [P([o.s, c]), P([o.e, c])] : [P([c, o.s]), P([c, o.e])], railTop: o.bot,
  })));

  /* ----- 房間 ----- */
  const clearOf = (id: string) => probeZones.find((z) => z.id === id)?.rect;
  const rooms = spaces.map((s) => {
    const cr = clearOf(s.id);
    return {
      id: s.id, name: s.name, kind: SPACE_KIND[s.id] ?? 'room', rect: R(s.rect), areaM2: r3(((s.rect[2] - s.rect[0]) * (s.rect[3] - s.rect[1])) / 1e4),
      clearRect: cr ? R(cr) : null, floor: floorZones.filter((f) => f.id === s.id || f.id.startsWith(`${s.id}-`)).map((f) => ({ material: f.material, rect: R(f.rect) })),
    };
  });

  /* ----- 拓撲：門＋沒有牆的開放邊界 ----- */
  const edges: { from: string; to: string; via: string; door?: string; doorKind?: string; widthM: number; at: V2 }[] = [];
  for (const d of doorOut) {
    const { W, o } = openingInfo(d.opening)!, m = (o.s + o.e) / 2;
    edges.push({ from: d.connects[0], to: d.connects[1], via: 'door', door: d.id, doorKind: d.kind, widthM: d.widthM, at: W.hor ? P([m, W.c]) : P([W.c, m]) });
  }
  for (let i = 0; i < SP.length; i++) for (let j = i + 1; j < SP.length; j++) {
    const A = SP[i].rect, B = SP[j].rect;
    const ix1 = Math.max(A[0], B[0]), ix2 = Math.min(A[2], B[2]), iy1 = Math.max(A[1], B[1]), iy2 = Math.min(A[3], B[3]);
    if (ix2 < ix1 - 0.5 || iy2 < iy1 - 0.5) continue;
    const horizontal = ix2 - ix1 >= iy2 - iy1;
    // 邊界線：交疊帶內若有平行的牆就取牆的中心線，否則取帶的中線
    const par = WALLS.filter((W) => W.hor === horizontal && W.c >= (horizontal ? iy1 : ix1) - 1 && W.c <= (horizontal ? iy2 : ix2) + 1)
      .map((W) => ({ W, ov: Math.min(W.e, horizontal ? ix2 : iy2) - Math.max(W.s, horizontal ? ix1 : iy1) })).filter((q) => q.ov > 10).sort((p, q) => q.ov - p.ov);
    const line = par.length ? par[0].W.c : horizontal ? (iy1 + iy2) / 2 : (ix1 + ix2) / 2;
    const [s0, s1] = horizontal ? [ix1, ix2] : [iy1, iy2];
    let run = 0, best = 0, bestMid = 0, start = s0;
    for (let t = s0; t <= s1 + 0.01; t += 0.5) {
      const open = !(horizontal ? covered(t, line) : covered(line, t));
      if (open) { if (run === 0) start = t; run += 0.5; if (run > best) { best = run; bestMid = start + run / 2; } } else run = 0;
    }
    if (best >= 30) edges.push({ from: SP[i].id, to: SP[j].id, via: 'open', widthM: r3(best / 100), at: horizontal ? P([bestMid, line]) : P([line, bestMid]) });
  }

  const nodes = [...rooms.map((r) => r.id), 'outside'].map((id) => {
    const room = rooms.find((r) => r.id === id), objs = objects.filter((o) => o.room === id);
    const list = (c: Category) => objs.filter((o) => o.category === c).map((o) => o.id);
    return {
      id, name: NAME[id], kind: room?.kind ?? 'outside', areaM2: room?.areaM2 ?? null, rect: room?.rect ?? null,
      neighbors: [...new Set(edges.flatMap((e) => (e.from === id ? [e.to] : e.to === id ? [e.from] : [])))],
      windows: windowOut.filter((w) => w.room === id).map((w) => w.id),
      downlights: lighting.downlights.filter((d) => roomAt(d.at[0], d.at[1]) === id).length,
      fixedObjects: list('fixed'), furniture: list('furniture'), decor: list('decor'),
    };
  });

  /* ----- 燈與相機 ----- */
  const lights = {
    downlights: lighting.downlights.map((d, i) => ({
      id: `downlight-${i + 1}`, kind: d.kind, position: [r3(X(d.at[0])), CEILING_H, r3(Z(d.at[1]))], room: roomAt(d.at[0], d.at[1]),
      lumens: DOWNLIGHT[d.kind].lm, beamDeg: DOWNLIGHT[d.kind].beam, ...(d.aim ? { aim: [r3(X(d.aim[0])), d.aim[2], r3(Z(d.aim[1]))] } : {}),
    })),
    fixtureLumens: lighting.lamps, stripLumensPerM: lighting.strips, colorTemperatureK: 2700,
    coves: coves.map((c) => ({ id: c.id, kind: c.kind, along: c.hor ? 'x' : 'z', from: r3(c.hor ? X(c.from) : Z(c.from)), to: r3(c.hor ? X(c.to) : Z(c.to)), wallFace: r3(c.hor ? Z(c.face) : X(c.face)) })),
    bulkheadUnderside: BULKHEAD_H,
  };
  const cams = {
    walkViewpoints: viewpoints.map((v) => ({ label: v.label, position: [r3(X(v.at[0])), 1.6, r3(Z(v.at[1]))], yawRad: v.yaw, pitchRad: v.pitch ?? -0.08 })),
    filmShots: SHOTS.map((s) => ({
      id: s.id, caption: s.caption ?? null, durationS: s.dur, focalMm: s.focal, light: s.light, toNightAtS: s.toNight ?? null,
      from: { position: [r3(X(s.from.at[0])), s.from.h, r3(Z(s.from.at[1]))], target: [r3(X(s.from.look[0])), s.from.lookH ?? s.from.h, r3(Z(s.from.look[1]))] },
      to: { position: [r3(X(s.to.at[0])), s.to.h, r3(Z(s.to.at[1]))], target: [r3(X(s.to.look[0])), s.to.lookH ?? s.to.h, r3(Z(s.to.look[1]))] },
      note: s.note,
    })),
  };

  const meta = {
    name: '嵐・悠・羊駝的家', generated: new Date().toISOString().slice(0, 10), source: 'src/data/layout.ts＋3D 模型實際量測',
    units: 'm', up: '+Y', axes: { x: '東（+X）', y: '上（+Y）', z: '南（+Z）；北為 −Z' },
    origin: '外廓西北角牆中心線（平面圖 px 70, 125），地板面 y = 0',
    fromPlanPx: 'x = (px − 70) / 100，z = (py − 125) / 100（平面圖 1 px = 1 cm）',
    ceilingHeight: CEILING_H, outline: { widthM: 10.25, depthM: 11.6, note: '外廓寬為東西外牆中心線；深度沿用原圖 11.60 m' },
    yaw: '物件正面方向：0° 朝南（+Z）、90° 朝東（+X）、180° 朝北、−90° 朝西（three.js rotation.y）',
  };
  const scene = {
    meta, rooms, walls: wallOut, doors: doorOut, windows: windowOut, railings: rails,
    solidBlocks: solidBlocks.map((r) => ({ rect: R(r), height: CEILING_H, note: '實牆量體，不可使用' })),
    objects, lights, cameras: cams,
  };
  const topology = { meta: { ...meta, note: '節點為空間，邊為門或沒有牆的開放邊界；widthM 為淨寬' }, nodes, edges };

  const files: [string, string][] = [
    ['02_Three.js場景資料/scene.json', JSON.stringify(scene, null, 2)],
    ['02_Three.js場景資料/場景資料說明.md', sceneDoc(scene)],
    ['03_空間拓撲與固定物件/topology.json', JSON.stringify(topology, null, 2)],
    ['03_空間拓撲與固定物件/空間拓撲與固定物件.md', topologyDoc(topology, objects, windowOut, doorOut)],
    ['README.md', readme(meta)],
  ];
  for (const [path, body] of files) {
    const res = await fetch(`/__kit?path=${encodeURIComponent(path)}`, { method: 'POST', body });
    if (!res.ok) throw new Error(`寫入 ${path} 失敗：${res.status}`);
  }
  console.info(`創作資料包：已寫入 ${files.length} 個檔案（物件 ${objects.length}、邊 ${edges.length}）`);
}

/* ---------- 說明文件 ---------- */
type Scene = { meta: Record<string, unknown>; rooms: { id: string; name: string; rect: number[]; areaM2: number; clearRect: number[] | null }[];
  walls: { id: string; exterior: boolean; start: V2; end: V2; thicknessM: number; openings: unknown[] }[];
  doors: { id: string; label: string; kind: string; widthM: number; connects: string[]; maxOpenDeg?: number }[];
  windows: { id: string; room: string; type: string; widthM: number; sill: number; head: number; frosted: boolean }[];
  objects: { id: string; category: Category; room: string | null }[] };
const f2 = (v: number) => v.toFixed(2);
const sz = (s: V3 | null) => (s ? `${f2(s[0])} × ${f2(s[2])} × ${f2(s[1])}` : '—');
const DOOR_KIND: Record<string, string> = { swing: '平開門', slide: '外掛拉門', slideGlass: '落地拉門' };
const WIN_TYPE: Record<string, string> = { slideOverFixed: '下固定＋上雙扇橫拉', slideFixedSlide: '橫拉－固定－橫拉', awning: '推射窗', fixed: '固定窗' };

function readme(meta: Record<string, unknown>): string {
  return `# 嵐・悠・羊駝的家｜創作資料包

產生日期：${meta.generated}　·　資料來源：3D 模型的單一資料來源 \`src/data/layout.ts\`，物件外框為模型實際量測

| 資料夾 | 內容 |
|---|---|
| \`01_住宅平面圖/\` | 平面配置圖 V5（SVG 向量檔；PDF 為 A3 直式，100% 列印即 1:50） |
| \`02_Three.js場景資料/\` | \`scene.json\`：房間、牆與開口、門、窗、實牆、每件物件（3D 外框、朝向、參數）、燈、相機；\`場景資料說明.md\` 為欄位說明與總表 |
| \`03_空間拓撲與固定物件/\` | \`topology.json\`：空間節點與連通（門、開放邊界、淨寬），每個空間的固定物件／活動家具／陳設；\`空間拓撲與固定物件.md\` 為圖與清單 |

## 座標系統（兩份 JSON 共用）

- 單位公尺，Y 朝上，X 朝東，Z 朝南（北為 −Z），與 three.js 預設一致
- 原點：外廓西北角的牆中心線、地板面（平面圖 px 70, 125；平面圖 1 px = 1 cm）
- 平面圖 px 換算：x = (px − 70) / 100、z = (py − 125) / 100
- 淨高 2.80 m（局部降板下緣 2.60 m）
- 物件朝向 yawDeg：0° 朝南、90° 朝東、180° 朝北、−90° 朝西（即 three.js 的 rotation.y）

## 重新產生

模型改了之後，三份資料可以重新產生：
- 平面圖：\`npm run plan\`
- 場景資料與拓撲：\`npm run dev\`，用瀏覽器開 \`http://localhost:5173/?nomerge&export\`，載入完成後會寫回 \`docs/creative-kit/\`
`;
}

function sceneDoc(s: Scene): string {
  const L: string[] = [];
  L.push('# Three.js 場景資料（scene.json）', '');
  L.push('座標系統見上層 README：公尺、Y 朝上、X 朝東、Z 朝南，原點為外廓西北角地板面。', '');
  L.push('## 欄位', '');
  L.push('| 欄位 | 內容 |', '|---|---|');
  L.push('| `meta` | 名稱、單位、座標軸、原點、平面圖換算、淨高、朝向定義 |');
  L.push('| `rooms[]` | 空間：`rect` [x1, z1, x2, z2]（牆中心線）、`clearRect`（牆面淨範圍，有的空間才有）、`areaM2`、`floor`（石材地坪範圍；其餘為木地板） |');
  L.push('| `walls[]` | 牆：`start`、`end`（中心線 [x, z]）、`thicknessM`、`height`、`exterior`，`openings[]` 為開口（window／door／rail、`span` 兩端點、`sill` 下緣、`head` 上緣） |');
  L.push('| `doors[]` | 門：種類、寬度、`connects` 兩側空間；平開門有鉸鏈點、開向、最大開啟角度與擋住它的物件；拉門有滑動方向與行程 |');
  L.push('| `windows[]` | 窗：所在空間、窗型、窗台、下緣／上緣高、可開扇下緣、霧面、窗簾盒 |');
  L.push('| `railings[]` | 陽台欄杆開口與欄杆高 |');
  L.push('| `solidBlocks[]` | 不可使用的實牆量體 |');
  L.push('| `objects[]` | 每件物件：`type`、中文 `name`、`category`（fixed 固定物件／furniture 活動家具／decor 陳設）、`room`、`bbox` {min, max}（實際量到的 3D 外框）、`center`、`size` [寬 x, 高 y, 深 z]、`yawDeg` 正面朝向、`params`（原始參數，座標已換成公尺；高度本來就是公尺） |');
  L.push('| `lights` | 崁燈位置與流明、燈具與燈條流明、間接燈溝、降板高度（2700K） |');
  L.push('| `cameras` | 漫遊視點（眼高 1.6 m）與影片分鏡的起訖相機位置、注視點、焦距、時長 |', '');
  L.push('## 空間', '', '範圍沿用模型的空間劃分（概略邊界）：客廳南緣與客房前走廊、公用衛浴、短走廊有約 0.2 m 重疊，中島東側到客廳窗的一塊不在任何範圍內（屬開放式客餐廚）；判斷物件屬於哪個空間時取較小的範圍，客餐廚之間取較近的。', '',
    '| id | 名稱 | 範圍（牆中心線，m） | 面積 m² |', '|---|---|---|---|');
  for (const r of s.rooms) L.push(`| ${r.id} | ${r.name} | x ${f2(r.rect[0])}–${f2(r.rect[2])}、z ${f2(r.rect[1])}–${f2(r.rect[3])} | ${f2(r.areaM2)} |`);
  L.push('', '## 門', '', '| id | 名稱 | 種類 | 淨寬 m | 連通 | 最大開啟 |', '|---|---|---|---|---|---|');
  const N = (id: string) => (id === 'outside' ? '戶外' : s.rooms.find((r) => r.id === id)?.name ?? id);
  for (const d of s.doors) L.push(`| ${d.id} | ${d.label} | ${DOOR_KIND[d.kind]} | ${f2(d.widthM)} | ${N(d.connects[0])} ↔ ${N(d.connects[1])} | ${d.maxOpenDeg ? `${d.maxOpenDeg}°` : '—'} |`);
  L.push('', '## 窗', '', '| id | 空間 | 窗型 | 寬 m | 下緣／上緣 m |', '|---|---|---|---|---|');
  for (const w of s.windows) L.push(`| ${w.id} | ${N(w.room)} | ${WIN_TYPE[w.type]}${w.frosted ? '（霧面）' : ''} | ${f2(w.widthM)} | ${f2(w.sill)}／${f2(w.head)} |`);
  L.push('', '## 牆', '', `共 ${s.walls.length} 道（外牆 ${s.walls.filter((w) => w.exterior).length}、內牆 ${s.walls.filter((w) => !w.exterior).length}），開口 ${s.walls.reduce((n, w) => n + w.openings.length, 0)} 處。`, '');
  const count = (c: Category) => s.objects.filter((o) => o.category === c).length;
  L.push('## 物件', '', `共 ${s.objects.length} 件：固定物件 ${count('fixed')}、活動家具 ${count('furniture')}、陳設 ${count('decor')}。逐件清單（依空間）見 \`03_空間拓撲與固定物件/空間拓撲與固定物件.md\`。`, '');
  L.push('## 在 three.js 裡用外框重建（示意）', '', '```js', "import * as THREE from 'three';", "const scene = await (await fetch('scene.json')).json();",
    'for (const o of scene.objects) {', '  if (!o.size) continue;', '  const box = new THREE.Mesh(new THREE.BoxGeometry(...o.size), new THREE.MeshStandardMaterial({ color: o.category === \'fixed\' ? 0x8c6a51 : 0xc6ad98 }));',
    '  box.position.set(...o.center);', '  world.add(box);', '}', '```', '',
    '外框是軸對齊的（AABB），已經包含物件的旋轉；`yawDeg` 是物件正面的朝向，要擺放替換模型時用。');
  return L.join('\n') + '\n';
}

function topologyDoc(t: { nodes: { id: string; name: string; kind: string; areaM2: number | null; windows: string[]; downlights: number; neighbors: string[] }[];
  edges: { from: string; to: string; via: string; door?: string; doorKind?: string; widthM: number }[] },
objects: { id: string; name: string; category: Category; room: string | null; center: V3 | null; size: V3 | null; yawDeg: number | null; type: string }[],
windows: { id: string; type: string; widthM: number; sill: number; head: number }[], doors: { id: string; label: string }[]): string {
  const N = (id: string) => t.nodes.find((n) => n.id === id)?.name ?? id;
  const L: string[] = [];
  L.push('# 空間拓撲與固定物件', '', '資料檔：`topology.json`（座標系統見上層 README）。房間尺寸為牆中心線，連通寬度為牆面到牆面的淨寬。', '',
    '物件分三類：**固定物件**（建築內建與系統櫃、木作、衛浴設備、燈具、電器、窗簾）、**活動家具**（可搬動的家具與地毯）、**陳設**（小物、植栽、掛畫、收納箱）。門與窗另列在 `../02_Three.js場景資料/scene.json` 的 `doors`、`windows`。', '');
  L.push('## 連通圖', '', '```mermaid', 'graph LR');
  for (const n of t.nodes) L.push(`  ${n.id.replace(/-/g, '_')}["${n.name}"]`);
  for (const e of t.edges) {
    const label = e.via === 'door' ? `${DOOR_KIND[e.doorKind!]} ${f2(e.widthM)}` : `開放 ${f2(e.widthM)}`;
    L.push(`  ${e.from.replace(/-/g, '_')} ${e.via === 'door' ? '---' : '==='}|${label}| ${e.to.replace(/-/g, '_')}`);
  }
  L.push('```', '', '粗線為沒有門的開放邊界，細線為門。', '');
  L.push('## 連通清單', '', '| 空間 A | 空間 B | 方式 | 淨寬 m |', '|---|---|---|---|');
  for (const e of t.edges) L.push(`| ${N(e.from)} | ${N(e.to)} | ${e.via === 'door' ? `${DOOR_KIND[e.doorKind!]}（${doors.find((d) => d.id === e.door)?.label}）` : '開放（無門）'} | ${f2(e.widthM)} |`);
  L.push('', '## 各空間的物件', '', '位置為物件中心 [x, z]（m），尺寸為外框 寬（x）× 深（z）× 高（y），朝向 0° 朝南、90° 朝東、180° 朝北、−90° 朝西。', '');
  const row = (o: (typeof objects)[number]) =>
    `| ${o.name} | \`${o.id}\` | ${o.center ? `${f2(o.center[0])}, ${f2(o.center[2])}` : '—'} | ${sz(o.size)} | ${o.yawDeg === null ? '—' : `${Math.round(o.yawDeg)}°`} |`;
  for (const n of t.nodes) {
    const objs = objects.filter((o) => o.room === n.id);
    if (n.id === 'outside') continue;
    L.push(`### ${n.name}（${n.id}）`, '');
    const win = n.windows.map((id) => windows.find((w) => w.id === id)!).map((w) => `${WIN_TYPE[w.type]} 寬 ${f2(w.widthM)} m（${f2(w.sill)}–${f2(w.head)} m）`);
    L.push(`- 面積 ${n.areaM2 === null ? '—' : f2(n.areaM2)} m²（牆中心線）；相鄰：${n.neighbors.map(N).join('、') || '—'}`);
    L.push(`- 窗：${win.join('；') || '無'}；崁燈 ${n.downlights} 盞`, '');
    for (const c of ['fixed', 'furniture', 'decor'] as Category[]) {
      const list = objs.filter((o) => o.category === c);
      if (!list.length) continue;
      L.push(`**${CATEGORY_NAME[c]}**`, '', '| 名稱 | id | 中心 x, z | 寬 × 深 × 高 m | 朝向 |', '|---|---|---|---|---|', ...list.map(row), '');
    }
  }
  return L.join('\n') + '\n';
}
