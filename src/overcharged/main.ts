import * as THREE from 'three';
import * as Kit from './kit';
import {
  CFG, DEST_NAME, ITEM_NAME, LEVELS, MAX_STARS, TUTORIAL_ORDERS, isReady, VEHICLE_NAME, createState, gateNeeds, grab, guide, problems, stars, target, tick, useHold, useTap,
  type Cargo, type Dest, type GameEvent, type ItemKind, type Slot, type State, type Vehicle, type VehicleKind,
} from './sim';
import './style.css';
import { createOcSfx, endSound, grabSound, soundForEvent, tapSound } from './sfx';

// The art kit is loosely typed (procedural, @ts-nocheck); treat it as `any` here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const K: any = Kit;
const BW = 540, BH = 960;
const P = K.P;
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const frame = $('#frame'), ui = $('#ui'), worldUi = $('#world-ui');

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
K.setupRenderer(renderer);
renderer.toneMappingExposure = .95;
renderer.setClearColor(0xbfeee6);
frame.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(33, BW / BH, .1, 200);
camera.position.set(0, 25.4, 21.2); camera.lookAt(0, 0, -.35); camera.updateMatrixWorld();
K.lights(scene, 7, new THREE.Vector3(0, 0, -1));
scene.traverse(o => { if ((o as THREE.DirectionalLight).isDirectionalLight && (o as THREE.DirectionalLight).castShadow) (o as THREE.DirectionalLight).shadow.mapSize.set(1536, 1536); });

function fit() {
  const s = Math.min(innerWidth / BW, innerHeight / BH);
  frame.style.width = `${BW * s}px`; frame.style.height = `${BH * s}px`;
  ui.style.transform = `scale(${s})`;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(BW * s, BH * s);
}
addEventListener('resize', fit); fit();

const add = <T extends THREE.Object3D>(o: T, x: number, z: number, ry = 0, y = 0) => { o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };

// floor + street + hedges
function tileTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#e3c99c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#f7e3bf' : '#efd3a3'; g.beginPath(); g.roundRect(i * 128 + 5, j * 128 + 5, 118, 118, 22); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 7); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 14), new THREE.MeshStandardMaterial({ map: tileTex(), roughness: .9 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -.5); floor.receiveShadow = true; scene.add(floor);
const flat = (w: number, d: number, c: number, x: number, z: number, y = .005) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: c, roughness: .95 })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m; };
flat(40, 7, 0x6f7a91, 0, -11.2, .002);
for (let x = -14; x < 15; x += 2) flat(1.1, .18, 0xffffff, x, -9.6, .01);
flat(40, 1.4, 0xe7e2da, 0, -7.8, .006);
for (const x of [-4.4, 4.4]) { const g = K.G(); K.rbox(g, 0x7fd48a, 0, .25, 0, .4, .5, 12.6, .2, { rough: .9 }); add(K.finish(g), x, -.6); }
for (const [x, z] of [[-4.4, -7.0], [4.4, -7.0], [-4.4, 5.6], [4.4, 5.6]]) { const g = K.G(); K.ball(g, 0x6cc979, 0, .55, 0, .45); K.ball(g, 0x8ee09a, .15, .75, .1, .28); K.rbox(g, 0xe39c6a, 0, .18, 0, .5, .36, .5, .12); add(K.finish(g), x, z); }

// ---------------- model factories ----------------
const ITEM_MODEL: Record<ItemKind, () => THREE.Group> = {
  helmet: () => K.helmet(), petCarrier: () => K.petCarrier(false), box: () => K.deliveryBox(),
  coldBox: () => K.coldBox(), childSeat: () => K.childSeat(), raincoat: () => K.raincoat(), peachBranch: () => K.peachBranch(), kumquatTree: () => K.kumquatTree(),
};
const CARGO_MODEL: Record<Cargo, () => THREE.Group> = {
  passenger: () => K.chibi({ shirt: P.orange, pants: 0x5a7cc8, hair: P.hairBrown, style: 'side', straw: true }),
  dog: () => K.dog(), goods: () => K.parcel(), fresh: () => K.fish(), family: () => K.family(), peach: () => K.peachBranch(), kumquat: () => K.kumquatTree(),
};
const VEHICLE_MODEL: Record<VehicleKind, () => THREE.Group> = { bike: () => K.scooter(), vf5: () => K.vf5(), vf9: () => K.vf9() };
const ROOF: Record<VehicleKind, number> = { bike: .72, vf5: 1.16, vf9: 1.36 };
/** One scale per object class, used everywhere (garage, carried, stations, gates, departing). */
const VEH_SCALE = .8, ITEM_SCALE = .7;
const DEST_EMOJI: Record<Dest, string> = { airport: '✈️', express: '📦', oldtown: '🏮', beach: '🏖️' };
/** Each destination has its own colour on the gate sign and the order ticket, so players match by colour, not by reading. */
const DEST_COLOR: Record<Dest, string> = { airport: '#3d8ef0', express: '#2ccbb8', oldtown: '#ff7a45', beach: '#f2a900' };
const CARGO_NAME: Record<Cargo, string> = { passenger: 'Khách', dog: 'Chó', goods: 'Hàng', fresh: 'Hàng tươi', family: 'Gia đình có em bé', peach: 'Cành đào', kumquat: 'Cây quất' };
/** Shown on the level card when an item is introduced. */
const ITEM_USE: Record<ItemKind, string> = { helmet: 'Khách đi xe máy', petCarrier: 'Chở chó mèo', box: 'Chở hàng', coldBox: 'Hàng tươi: cá, kem, rau', childSeat: 'Gia đình có em bé (chỉ VF 9)', raincoat: 'Trời mưa: mọi đơn xe máy', peachBranch: 'Khách mua đào Tết (xe máy)', kumquatTree: 'Khách mua quất Tết (xe máy)' };

// ---------------- static stations ----------------
const GARAGE_COLOR: Record<VehicleKind, number> = { bike: 0xff9a4a, vf5: 0x2ccbb8, vf9: 0x5a7cc8 };
const ITEM_TINT: Record<ItemKind, number> = { helmet: 0xff5d6c, petCarrier: 0xa78bfa, box: 0x2ccbb8, coldBox: 0x3d8ef0, childSeat: 0xff8fb1, raincoat: 0xffc61a, peachBranch: 0xff9ec4, kumquatTree: 0xff9a1f };
let stationRefs: { wash?: THREE.Group; repair?: THREE.Group; rack?: THREE.Group } = {};
/** Everything that depends on the level (stations, decor) lives here and is rebuilt per level. */
const levelGroup = new THREE.Group(); scene.add(levelGroup);
const addL = <T extends THREE.Object3D>(o: T, x: number, z: number, ry = 0, y = 0) => { o.position.set(x, y, z); o.rotation.y = ry; levelGroup.add(o); return o; };
/** Painted floor marking (emoji/glyph), world-aligned so it always reads upright. */
function floorDecal(glyph: string, x: number, z: number, size: number, opacity = .85) {
  const tex = K.textTex([[glyph, 170]], { bg: 'rgba(0,0,0,0)', w: 256, h: 256, radius: 0 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .075, z); levelGroup.add(m); return m;
}
// Tow truck lives off-screen and drives in when a vehicle is dropped on the tow pad.
const towTruck = K.towTruck(); towTruck.scale.setScalar(.85); towTruck.rotation.y = Math.PI / 2; towTruck.visible = false; scene.add(towTruck);
function iconTex(key: string) { const t = new THREE.TextureLoader().load(icons[key]); t.colorSpace = THREE.SRGBColorSpace; return t; }
function buildStations(slots: Slot[]) {
  for (const s of slots) {
    if (s.kind === 'gate') addL(K.gate(DEST_NAME[s.dest!].toUpperCase(), DEST_EMOJI[s.dest!], DEST_COLOR[s.dest!]), s.x, s.z - .1).scale.set(s.w / 1.75, 1, 1);
    const outward = s.x < 0 ? Math.PI / 2 : -Math.PI / 2; // edge stations put their machinery against the wall
    if (s.kind === 'wash') { const m = addL(K.carWash(), s.x, s.z, outward); m.scale.setScalar(.9); stationRefs.wash = m; }
    if (s.kind === 'charger') addL(K.charger(), s.x + .1, s.z, outward).scale.set(1.25, 1, 1);
    if (s.kind === 'garage') addL(K.bayPad(GARAGE_COLOR[s.spawns!], iconTex('v:' + s.spawns)), s.x, s.z);
    if (s.kind === 'park') addL(K.parkSpot(), s.x, s.z).scale.set(.92, 1, .95);
    if (s.kind === 'repair') { const m = addL(K.repairBay(), s.x, s.z, outward); m.scale.set(.95, 1, .9); stationRefs.repair = m; floorDecal('🔧', s.x, s.z, 1.1, .55); }
    if (s.kind === 'crate') addL(K.itemCrate(ITEM_MODEL[s.item!], iconTex('i:' + s.item), ITEM_TINT[s.item!], ITEM_SCALE), s.x, s.z);
    if (s.kind === 'return') addL(K.towPad(), s.x, s.z);
    if (s.kind === 'extinguisher') stationRefs.rack = addL(K.extinguisherRack(), s.x, s.z);
  }
}

function buildDecor(level: State['level']) {
  if (level.tet) {
    for (const x of [-4.4, 4.4]) for (const z of [-4.2, -1.2, 1.8]) { const l = K.lantern(); addL(l, x, z, 0, 1.25); const post = K.G(); K.cap(post, 0x7a4a2a, 0, .5, 0, .03, .7); addL(K.finish(post), x, z); }
    for (const [x, z] of [[-4.4, 5.6], [4.4, 5.6]]) addL(K.peachTree(), x, z + .1).scale.setScalar(.9);
  }
  if (level.rain) {
    const puddle = (x: number, z: number, r: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshStandardMaterial({ color: 0x8fb8d8, roughness: .05, metalness: .2, transparent: true, opacity: .55 })); m.rotation.x = -Math.PI / 2; m.scale.y = .6; addL(m, x, z, 0, .02); };
    for (const [x, z, r] of [[-1.6, 1.6, .5], [1.4, 2.4, .4], [.3, -3.2, .55], [-1.9, -4.6, .35], [2.0, -.2, .3]]) puddle(x, z, r);
  }
  // weather & lighting
  renderer.toneMappingExposure = level.rain ? .72 : .95;
  renderer.setClearColor(level.rain ? 0x8aa3ad : 0xbfeee6);
  $('#rain').classList.toggle('on', !!level.rain);
}
/** Cooldown ring shown on an empty vehicle bay while the next vehicle rolls in. */
const bayRings = new Map<number, HTMLElement>();
function syncBayRings() {
  for (const s of st.slots) {
    if (s.kind !== 'garage') continue;
    let e = bayRings.get(s.id);
    if (!e) { e = el('div', 'bay-cd', `<img src="${icons['v:' + s.spawns]}" alt="">`); worldUi.append(e); bayRings.set(s.id, e); place(e, proj(s.x, .3, s.z)); }
    const cooling = s.vehicle == null && s.refill != null;
    e.style.display = cooling ? '' : 'none';
    if (cooling) e.style.setProperty('--p', `${(1 - s.refill! / CFG.garageRefill) * 360}deg`);
  }
}
function rebuildWorld() {
  for (const e of bayRings.values()) e.remove(); bayRings.clear();
  disposeTree(levelGroup, true); levelGroup.clear(); stationRefs = {};
  buildStations(st.slots); buildDecor(st.level);
}

// ---------------- vehicle views ----------------
const MUD_SPOTS: Record<VehicleKind, number[][]> = {
  bike: [[.2, .55, -.1, .08], [-.2, .5, -.2, .08], [.15, .38, .3, .07], [-.2, .62, .25, .07]],
  vf5: K.carMud,
  vf9: K.carMud.map(([x, y, z, s]: number[]) => [x * 1.1, y + .1, z * 1.3, s]),
};
interface VView { full?: boolean; charred?: boolean; flames: THREE.Group; smoking?: boolean; dmg: THREE.Group; born: number; g: THREE.Group; body: THREE.Group; mud: THREE.Group; smoke: THREE.Group; holder: THREE.Group; itemKey: string; kind: VehicleKind; bubble: HTMLElement; ring: HTMLElement }
const views = new Map<number, VView>();
function makeView(v: Vehicle): VView {
  const g = new THREE.Group(), body = VEHICLE_MODEL[v.kind]();
  g.add(body);
  const mud = K.G(); K.mud(mud, MUD_SPOTS[v.kind]); body.add(K.finish(mud));
  const smoke = K.G(); K.smoke(smoke, ROOF[v.kind] + .2); g.add(smoke);
  const holder = K.G(); holder.position.y = ROOF[v.kind]; body.add(holder);
  const dmg = K.damage(v.kind); body.add(dmg);
  const flames = K.flames(0); flames.position.y = ROOF[v.kind] * .55; flames.scale.setScalar(v.kind === 'bike' ? 1.5 : 2.1); flames.visible = false; body.add(flames);
  scene.add(g);
  const bubble = el('div', 'bub'); worldUi.append(bubble);
  const ring = el('div', 'ring'); worldUi.append(ring);
  return { flames, dmg, born: performance.now(), g, body, mud, smoke, holder, itemKey: '', kind: v.kind, bubble, ring };
}
/** Free GPU buffers of a removed subtree. Materials come from kit's shared cache, so only geometries (and, on level rebuild, textures) are released. */
function disposeTree(o: THREE.Object3D, textures = false) {
  o.traverse((n: any) => {
    n.geometry?.dispose?.();
    if (textures) for (const m of [].concat(n.material ?? [])) (m as any).map?.dispose?.();
  });
}
function disposeView(id: number) { const w = views.get(id); if (!w) return; scene.remove(w.g); disposeTree(w.g); w.bubble.remove(); w.ring.remove(); views.delete(id); }

// ---------------- player ----------------
const player = K.chibi({ shirt: P.teal, hair: P.hairDark, style: 'spiky', accent: P.yellow });
player.scale.setScalar(1.2); player.userData.head.rotation.x = -.4; scene.add(player);
const handHolder = K.G(); handHolder.position.set(0, .48, .4); player.add(handHolder);
let handKind: ItemKind | 'tool' | null = null;

// target highlight frame
function frameTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.strokeStyle = '#ffffff'; g.lineWidth = 18; g.setLineDash([34, 22]); g.beginPath(); g.roundRect(14, 14, 228, 228, 50); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const highlight = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: frameTex(), transparent: true, color: 0xffe066, depthWrite: false }));
highlight.rotation.x = -Math.PI / 2; highlight.position.y = .09; scene.add(highlight);

// ---------------- icons (rendered thumbnails) ----------------
const icons: Record<string, string> = {};
function renderIcons() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(96, 96); r.setClearColor(0, 0);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  const shot = (key: string, obj: THREE.Object3D) => {
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff6ea, 0xb7c7e6, 1.6));
    const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(-2, 5, 4); sc.add(d); sc.add(obj);
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(26, 1, .05, 100);
    const rad = Math.max(size.x, size.y, size.z) * .62;
    cam.position.copy(ctr).addScaledVector(new THREE.Vector3(.55, .6, 1).normalize(), rad / Math.tan(THREE.MathUtils.degToRad(13)));
    cam.lookAt(ctr); r.render(sc, cam); icons[key] = r.domElement.toDataURL();
  };
  for (const k of Object.keys(VEHICLE_MODEL) as VehicleKind[]) shot('v:' + k, VEHICLE_MODEL[k]());
  for (const k of Object.keys(ITEM_MODEL) as ItemKind[]) shot('i:' + k, ITEM_MODEL[k]());
  for (const k of Object.keys(CARGO_MODEL) as Cargo[]) shot('c:' + k, CARGO_MODEL[k]());
  r.dispose();
}
renderIcons();

// ---------------- DOM helpers ----------------
function el(tag: string, cls = '', html = '') { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
const SVG = {
  battery: '<svg viewBox="0 0 32 32"><rect x="3" y="9" width="23" height="14" rx="4" fill="#fff" stroke="#5b5a75" stroke-width="2.5"/><rect x="26" y="13" width="4" height="6" rx="1.5" fill="#5b5a75"/><rect x="6.5" y="12.5" width="5" height="7" rx="1.5" fill="#ff5d6c"/></svg>',
  mud: '<svg viewBox="0 0 32 32"><path d="M16 3C22 11 25 15 25 20a9 9 0 0 1-18 0c0-5 3-9 9-17z" fill="#b07c45"/><circle cx="12.5" cy="19" r="3" fill="#e0b07a"/></svg>',
  wrench: '<svg viewBox="0 0 32 32"><path d="M7 25l11-11a6 6 0 0 1 7.5-7.5l-4 4 1 3 3 1 4-4A6 6 0 0 1 22 18L11 29z" fill="#9aa6bd"/></svg>',
  fire: '<svg viewBox="0 0 32 32"><path d="M16 3c2 6 9 8 9 16a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 5 3 5-1-5 0-9 2-13z" fill="#ff7a3c"/><path d="M16 17c2 2 4 3 4 6a4 4 0 0 1-8 0c0-2 2-4 4-6z" fill="#ffd54d"/></svg>',
  ok: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="#6fd67a"/><path d="M10 16.5l4 4 8-9" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
const v3 = new THREE.Vector3();
const qTmp = new THREE.Quaternion();
function proj(x: number, y: number, z: number): [number, number] { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * BW, (1 - v3.y) / 2 * BH]; }
function place(e: HTMLElement, [x, y]: [number, number]) { e.style.transform = `translate(${x}px, ${y}px)`; }


// ---------------- audio ----------------
const sfx = createOcSfx();
function syncMute() {
  const b = $('#mute'), m = sfx.isMuted();
  b.textContent = m ? '🔇' : '🔊'; b.setAttribute('aria-pressed', String(m)); b.setAttribute('aria-label', m ? 'Bật âm thanh' : 'Tắt âm thanh');
}
/** Haptics (Android Chrome & most Android browsers; iOS Safari has no Vibration API, so this is a no-op there). */
const HAPTIC = { tap: 10, scrub: 6, served: [25, 40, 70], expired: [160], reject: [25, 30, 25], burnt: [90, 60, 90], order: [15], throw: [12], smoke: [50, 50, 50], levelUp: [30, 40, 30, 40, 90] };
function buzz(p: number | number[]) { try { navigator.vibrate?.(p); } catch { /* unsupported */ } }
function unlockAudio() { sfx.unlock(); }

// ---------------- game state & UI ----------------
let st: State = createState();
let running = false;
rebuildWorld();
const hud = { score: $('#score'), combo: $('#combo'), timer: $('#timer'), tickets: $('#tickets'), hint: $('#hint'), toast: $('#toast') };
const ticketEls = new Map<number, HTMLElement>();

function ticketHtml(o: State['orders'][number]) {
  const img = (k: string, cls = '') => `<span class="chip ${cls}"><img src="${icons[k]}" alt=""></span>`;
  return `<div class="hd"><span class="app">APP</span><b>${VEHICLE_NAME[o.vehicle]}</b><span class="dest" style="background:${DEST_COLOR[o.dest]}">${DEST_EMOJI[o.dest]} ${DEST_NAME[o.dest]}</span></div>
    <div class="row ${o.items.length > 1 ? 'many' : ''}">${img('v:' + o.vehicle)}${['peach', 'kumquat'].includes(o.cargo) ? '' : img('c:' + o.cargo)}${o.items.length ? `<span class="plus">+</span>${o.items.map(i => img('i:' + i, 'need')).join('')}` : '<span class="chip none">✓</span>'}</div>
    <div class="bar"><i></i></div>`;
}
function syncTickets() {
  const ids = new Set(st.orders.map(o => o.id));
  for (const [id, e] of ticketEls) if (!ids.has(id)) { e.classList.add('gone'); setTimeout(() => e.remove(), 260); ticketEls.delete(id); }
  for (const o of st.orders) {
    let e = ticketEls.get(o.id);
    if (!e) { e = el('div', 'tk', ticketHtml(o)); e.title = `${CARGO_NAME[o.cargo]}${o.items.length ? ` · cần ${o.items.map(i => ITEM_NAME[i]).join(' + ')}` : ''}`; hud.tickets.append(e); ticketEls.set(o.id, e); }
    const p = Math.max(0, o.timeLeft / o.total);
    const bar = e.querySelector('i') as HTMLElement;
    bar.style.width = `${p * 100}%`; bar.style.background = p > .6 ? '#6fd67a' : p > .3 ? '#ffc94a' : '#ff5d6c';
    e.classList.toggle('urgent', p < .25);
  }
}
function popup(text: string, x: number, y: number, z: number, cls = '') {
  const e = el('div', `pop ${cls}`, text); worldUi.append(e); place(e, proj(x, y, z));
  setTimeout(() => e.remove(), 1100);
}
let toastT = 0;
function toast(msg: string) { hud.toast.textContent = msg; hud.toast.classList.add('show'); toastT = 1.4; }

// departing / flying effects
interface Fx { t: number; dur: number; update: (k: number) => void; done: () => void }
const fxs: Fx[] = [];
function handleEvent(e: GameEvent) {
  const snd = soundForEvent(e); if (snd) sfx.play(snd);
  if (e.type === 'served') {
    const w = views.get(e.vehicle.id); if (!w) return;
    w.bubble.remove(); w.ring.remove(); views.delete(e.vehicle.id);
    const cargo = CARGO_MODEL[e.order.cargo](); cargo.scale.setScalar(.45); cargo.position.set(.15, ROOF[e.vehicle.kind] + .05, -.25); w.body.add(cargo);
    const sx = e.slot.x, sz = e.slot.z;
    fxs.push({ t: 0, dur: 2.2, update: k => {
      if (k < .35) { const q = k / .35; w.g.position.set(sx, 0, sz - q * q * 3.4); w.g.rotation.y = Math.PI; }
      else { const q = (k - .35) / .65; w.g.rotation.y = Math.PI / 2; w.g.position.set(sx + q * q * 16, 0, sz - 3.4); }
    }, done: () => { scene.remove(w.g); disposeTree(w.g); } });
    popup(`+${e.points}`, sx, 2.2, sz, 'good');
    buzz(HAPTIC.served);
  }
  if (e.type === 'returned') {
    popup(`-${CFG.returnFee}`, e.slot.x, 1.8, e.slot.z, 'bad');
  }
  if (e.type === 'expired') { toast(`Khách hủy chuyến ${VEHICLE_NAME[e.order.vehicle]} → ${DEST_NAME[e.order.dest]}`); buzz(HAPTIC.expired); }
  if (e.type === 'newOrder') buzz(HAPTIC.order);
  if (e.type === 'tutorialDone') { banner('Xong học việc!', 'Ca thật bắt đầu: 3 phút, khách đặt liên tục'); buzz(HAPTIC.levelUp); }
  if (e.type === 'reject') { toast(e.reason); buzz(HAPTIC.reject); }
  if (e.type === 'fire') { toast('🔥 Quá sạc, xe bốc cháy! Lấy bình cứu hoả'); buzz(HAPTIC.burnt); }
  if (e.type === 'extinguished') { popup('Đã dập lửa!', e.slot.x, 2, e.slot.z, 'good'); toast('Xe cháy rụi: bê ra xe cẩu'); }
  if (e.type === 'throw') {
    const m = ITEM_MODEL[e.kind](); m.scale.setScalar(ITEM_SCALE); scene.add(m);
    const { from, to } = e;
    fxs.push({ t: 0, dur: .38, update: k => { m.position.set(from.x + (to!.x - from.x) * k, 1 + Math.sin(k * Math.PI) * 1.6 + (e.hit ? k * .3 : -k), from.z + (to!.z - from.z) * k); m.rotation.y = k * 8; }, done: () => { scene.remove(m); disposeTree(m); } });
    if (!e.hit) { setTimeout(() => toast('Ném trượt! Đồ rơi mất'), 300); sfx.play('throwMiss'); }
    buzz(HAPTIC.throw);
  }
}

// ---------------- input ----------------
/** CẦM with a sound picked from what the hands held before/after. */
function doGrab() {
  const before = st.player.held, tg = target(st), n = st.events.length;
  grab(st);
  const sounded = st.events.slice(n).some(e => soundForEvent(e) != null);
  const snd = grabSound(before, st.player.held, sounded, tg?.kind); if (snd) sfx.play(snd);
}
/** THAO TÁC tap with scrub / wrench / fixed sounds. */
function doTap() {
  const tg = target(st), v = tg?.vehicle != null && !st.player.held ? st.vehicles.get(tg.vehicle) : undefined;
  const snap = () => v ? { dirt: v.dirt, broken: v.broken, repair: v.repair } : null;
  const b = snap(); useTap(st);
  const snd = tapSound(b, snap()); if (snd) sfx.play(snd);
}
const keys = new Set<string>();
let useHeld = false, dashQueued = false;
const stick = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
addEventListener('keydown', e => {
  if (running && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code); unlockAudio();
  if (e.code === 'KeyM') { sfx.toggleMuted(); syncMute(); }
  if (!running) return;
  if (e.code === 'Space' || e.code === 'KeyJ') doGrab();
  if (e.code === 'KeyE' || e.code === 'KeyK') { doTap(); useHeld = true; }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') dashQueued = true;
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyE' || e.code === 'KeyK') useHeld = false; });

const stickZone = $('#stick-zone'), stickBase = $('#stick-base'), stickKnob = $('#stick-knob');
const uiScale = () => frame.getBoundingClientRect().width / BW;
stickZone.addEventListener('pointerdown', e => {
  unlockAudio(); stick.active = true; stick.id = e.pointerId; const r = frame.getBoundingClientRect(), s = uiScale();
  stick.ox = (e.clientX - r.left) / s; stick.oy = (e.clientY - r.top) / s; stick.x = stick.y = 0;
  stickZone.setPointerCapture(e.pointerId); stickBase.classList.add('on');
  stickBase.style.transform = `translate(${stick.ox - 56}px, ${stick.oy - 56}px)`; stickKnob.style.transform = 'translate(0,0)';
});
stickZone.addEventListener('pointermove', e => {
  if (!stick.active || e.pointerId !== stick.id) return;
  const r = frame.getBoundingClientRect(), s = uiScale();
  let dx = (e.clientX - r.left) / s - stick.ox, dy = (e.clientY - r.top) / s - stick.oy; const l = Math.hypot(dx, dy), m = 48;
  if (l > m) { dx *= m / l; dy *= m / l; }
  stick.x = dx / m; stick.y = dy / m; stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
});
const endStick = (e: PointerEvent) => { if (e.pointerId !== stick.id) return; stick.active = false; stick.x = stick.y = 0; stickBase.classList.remove('on'); };
stickZone.addEventListener('pointerup', endStick); stickZone.addEventListener('pointercancel', endStick);
function bindBtn(id: string, down: () => void, up?: () => void) {
  const b = $(id);
  b.addEventListener('pointerdown', e => { e.preventDefault(); unlockAudio(); b.classList.add('press'); b.setPointerCapture(e.pointerId); if (running) down(); });
  const release = () => { b.classList.remove('press'); up?.(); };
  b.addEventListener('pointerup', release); b.addEventListener('pointercancel', release);
}
bindBtn('#btn-grab', () => { doGrab(); buzz(HAPTIC.tap); });
bindBtn('#btn-use', () => { doTap(); useHeld = true; buzz(HAPTIC.scrub); }, () => { useHeld = false; });
bindBtn('#btn-dash', () => { dashQueued = true; buzz(HAPTIC.tap); });

function readMove() {
  let mx = stick.x, mz = stick.y;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
  return { mx, mz };
}

// ---------------- per-frame sync ----------------
function slotOf(id: number) { return st.slots.find(s => s.vehicle === id) ?? null; }
function syncVehicles(t: number, repairing: boolean) {
  for (const id of [...views.keys()]) if (!st.vehicles.has(id)) disposeView(id);
  for (const v of st.vehicles.values()) {
    let w = views.get(v.id); if (!w) { w = makeView(v); views.set(v.id, w); }
    const s = slotOf(v.id), held = st.player.held?.type === 'vehicle' && st.player.held.id === v.id;
    let y = 0, rot = 0;
    const sc = VEH_SCALE;
    if (held) {
      const p = st.player; rot = p.face;
      y = 1.66 + Math.sin(t * 10) * (p.moving ? .04 : .01);
      w.g.position.set(p.x, y, p.z);
    } else if (s?.kind === 'garage') {
      const age = Math.min(1, (performance.now() - w.born) / 600);
      w.g.position.set(s.x, 0, s.z + (1 - age) * (1 - age) * 1.8); rot = Math.PI; // rolls in from below
    } else if (s?.kind === 'return') {
      rot = Math.PI / 2;
      const k = 1 - (s.towT ?? 0) / CFG.towSeconds, off = k > .55 ? ((k - .55) / .45) ** 2 * 9 : 0;
      w.g.position.set(s.x + off, 0, s.z);
      w.body.rotation.x = -Math.min(1, Math.max(0, (k - .42) / .1)) * .22; // front lifted by the hook
    } else if (s) {
      if (s.kind === 'wash') y = .2;
      if (s.kind === 'repair') y = .2 + (stationRefs.repair?.userData.platform.position.y ?? 0);
      if (s.kind === 'gate') rot = Math.PI;
      w.g.position.set(s.kind === 'charger' ? s.x - .18 : s.x, y, s.z);
    }
    if (s?.kind !== 'return') w.body.rotation.x = 0;
    w.g.rotation.y = rot; w.g.scale.setScalar(sc);
    const pr = problems(v);
    const mudKids = w.mud.children, show = Math.ceil(v.dirt * mudKids.length);
    mudKids.forEach((c, i) => { c.visible = i < show; });
    w.smoke.visible = pr.smoking || pr.charred;
    w.flames.visible = pr.burning;
    if (pr.burning) w.flames.children.forEach((c, i) => { const f = .75 + .35 * Math.abs(Math.sin(t * 11 + i * 1.7)); c.scale.set(f, f * (.8 + (v.fire ?? 1) * .5), f); });
    if (pr.charred && !w.charred) { w.charred = true; K.charr(w.body); w.mud.visible = false; w.dmg.visible = false; }
    if (pr.smoking && !w.smoking) { buzz(HAPTIC.smoke); sfx.play('smoke'); }
    const full = s?.kind === 'charger' && v.battery >= 1 && !pr.charred;
    if (full && !w.full) sfx.play('charged');
    w.full = full;
    w.smoking = pr.smoking;
    if (pr.smoking) w.smoke.children.forEach((c, i) => { c.position.y = ROOF[v.kind] + .2 + ((t * .8 + i * .33) % 1) * .9; (c as THREE.Mesh).scale.setScalar(.12 + ((t * .8 + i * .33) % 1) * .18); });
    w.body.rotation.z = v.broken ? -.04 : 0; w.dmg.visible = v.broken && !pr.charred;
    if (v.broken && w.dmg.userData.stars) {
      const stars: THREE.Group = w.dmg.userData.stars; stars.rotation.y = t * 3; stars.updateMatrixWorld();
      stars.getWorldQuaternion(qTmp).invert();
      for (const c of stars.children) c.quaternion.copy(qTmp).multiply(camera.quaternion); // billboard toward camera
    }
    const key = v.items.join(',');
    if (w.itemKey !== key) {
      w.holder.clear(); w.itemKey = key;
      // bike: stacked along the rear rack; cars: side by side on the roof rack
      const slotsZ = v.kind === 'bike' ? [-.22, .18] : v.items.length === 1 ? [-.1] : v.items.length === 2 ? [-.35, .2] : [-.5, -.05, .4];
      v.items.forEach((it, i) => { const m = ITEM_MODEL[it](); m.scale.setScalar(ITEM_SCALE / VEH_SCALE * (v.items.length > 2 ? .85 : 1)); m.position.z = slotsZ[i] ?? 0; w.holder.add(m); });
    }
    // bubble
    const parts: string[] = [];
    // Show, don't tell: mud, dents and smoke are visible on the model; only battery needs an icon.
    if (pr.lowBattery) parts.push(SVG.battery);
    if (s?.kind === 'gate') {
      const needs = gateNeeds(st, v, s.dest!);
      const missing = needs.filter(n => n.startsWith('item:'));
      if (missing.length) parts.push(missing.map(n => `<img src="${icons['i:' + n.slice(5)]}">`).join('') + '<em>thiếu</em>');
      if (needs.includes('noOrder')) parts.push('<em>chưa có đơn</em>');
    } else if (!parts.length && isReady(v)) parts.push(SVG.ok);
    const html = parts.join('');
    w.bubble.style.display = html ? '' : 'none';
    if (w.bubble.dataset.h !== html) { w.bubble.innerHTML = html; w.bubble.dataset.h = html; }
    const top = y + ROOF[v.kind] * sc + .55 + (v.items.length ? .45 : 0);
    place(w.bubble, proj(w.g.position.x, top, w.g.position.z));
    // progress ring
    let ring: [number, string, string] | null = null;
    if (s?.kind === 'wash' && pr.dirty) ring = [1 - v.dirt, '#5ab8ff', '🫧'];
    if (s?.kind === 'charger' && !pr.charred) ring = pr.lowBattery ? [v.battery, '#6fd67a', '⚡'] : [1, v.overcharge > CFG.overchargeGrace ? '#ff5d6c' : '#6fd67a', v.overcharge > CFG.overchargeGrace ? '🔥' : '✔'];
    if (s?.kind === 'repair' && pr.broken) ring = [v.repair, '#ff9a4a', '🔧'];
    if (pr.burning) ring = [1 - (v.fire ?? 1), '#5ab8ff', '🧯'];
    w.ring.style.display = ring ? '' : 'none';
    if (ring) {
      w.ring.style.background = `conic-gradient(${ring[1]} ${ring[0] * 360}deg, #ffffffcc 0)`;
      w.ring.innerHTML = `<i>${ring[2]}</i>`;
      w.ring.classList.toggle('blink', s?.kind === 'charger' && !pr.lowBattery);
      const [px, py] = proj(w.g.position.x + (v.kind === 'bike' ? .6 : .85) * sc, y + .8, w.g.position.z);
      place(w.ring, [px, py]);
    }
  }
  // player
  const p = st.player;
  player.position.set(p.x, 0, p.z); player.rotation.y = p.face;
  const held = p.held;
  const mode = held?.type === 'vehicle' ? 'carryHigh' : held?.type === 'item' || held?.type === 'tool' ? 'carry' : repairing || (performance.now() - lastScrub < 250) ? 'scrub' : 'idle';
  K.poseChibi(player, mode, t, p.moving);
  const hk: ItemKind | 'tool' | null = held?.type === 'item' ? held.kind : held?.type === 'tool' ? 'tool' : null;
  if (hk !== handKind) { handHolder.clear(); handKind = hk; if (hk) { const m = hk === 'tool' ? K.extinguisher() : ITEM_MODEL[hk](); m.scale.setScalar((hk === 'tool' ? .9 : ITEM_SCALE) / player.scale.x); handHolder.add(m); } }
  if (stationRefs.rack) stationRefs.rack.userData.ext.visible = held?.type !== 'tool';
  // highlight
  const tg = target(st);
  highlight.visible = !!tg;
  if (tg) { highlight.position.set(tg.x, .09, tg.z); highlight.scale.set(tg.w + .35, tg.d + .35, 1); (highlight.material as THREE.MeshBasicMaterial).opacity = .65 + Math.sin(t * 8) * .3; }
}
let lastScrub = 0, hapticT = 0, sprayT = 0;

// ---------------- tutorial guide ----------------
const arrow = el('div', 'guide-arrow', '<svg viewBox="0 0 64 72"><path d="M20 4h24v30h14L32 66 6 34h14z" fill="#ffd54d" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>');
worldUi.append(arrow);
const btns = { grab: $('#btn-grab'), use: $('#btn-use') };
const dashBtn = $('#btn-dash');
function syncGuide(t: number) {
  const gd = running ? guide(st) : null;
  const guided = st.tutorial || st.orders.some(o => o.id === st.introOrderId);
  const show = !!gd?.slot && guided;
  arrow.style.display = show ? '' : 'none';
  if (show) {
    const s = gd!.slot!, v = s.vehicle != null ? st.vehicles.get(s.vehicle) : null;
    const top = v ? (s.kind === 'repair' ? .6 : s.kind === 'wash' ? .2 : 0) + ROOF[v.kind] * VEH_SCALE + (v.broken ? 1.7 : 1.1) : s.kind === 'crate' ? 1.7 : 1.5;
    const [x, y] = proj(s.x, top, s.kind === 'charger' ? s.z + .35 : s.z);
    place(arrow, [x, y - Math.abs(Math.sin(t * 5)) * 14]);
  }
  btns.grab.classList.toggle('guide', guided && gd?.button === 'grab');
  btns.use.classList.toggle('guide', guided && (gd?.button === 'use' || gd?.button === 'hold'));
  syncActionButtons();
}
/** Context-sensitive button faces: icon + verb follow what the player is holding and facing. */
function actionFaces(): { use: [string, string, boolean]; grab: [string, string] } {
  const p = st.player, held = p.held, tg = target(st);
  const tv = tg?.vehicle != null ? st.vehicles.get(tg.vehicle) : null;
  let use: [string, string, boolean] = ['🧽', 'THAO TÁC', false];
  if (held?.type === 'tool') use = ['🧯', 'GIỮ ĐỂ XỊT', true];
  else if (held?.type === 'item') use = ['🎯', 'NÉM', true];
  else if (!held && tg?.kind === 'wash' && tv && tv.dirt > 0) use = ['🧽', 'CỌ', true];
  else if (!held && tg?.kind === 'repair' && tv?.broken) use = ['🔧', 'SỬA', true];
  let grabFace: [string, string] = ['✋', 'CẦM'];
  if (held?.type === 'vehicle') grabFace = ['⬇️', 'ĐẶT'];
  else if (held?.type === 'tool') grabFace = tg?.kind === 'extinguisher' ? ['↩️', 'CẤT'] : ['🧯', 'CẦM BÌNH'];
  else if (held?.type === 'item') grabFace = tg?.kind === 'crate' && tg.item === held.kind ? ['↩️', 'CẤT'] : tv && tg?.kind !== 'garage' && tg?.kind !== 'return' ? ['🔩', 'GẮN'] : ['✋', 'ĐANG CẦM'];
  return { use, grab: grabFace };
}
let lastFaces = '';
function syncActionButtons() {
  const f = running ? actionFaces() : { use: ['🧽', 'THAO TÁC', false] as [string, string, boolean], grab: ['✋', 'CẦM'] as [string, string] };
  const key = f.use.join() + f.grab.join();
  if (key === lastFaces) return; lastFaces = key;
  btns.use.querySelector('small')!.textContent = f.use[0]; btns.use.querySelector('b')!.textContent = f.use[1];
  btns.use.classList.toggle('idle', !f.use[2]);
  btns.grab.querySelector('small')!.textContent = f.grab[0]; btns.grab.querySelector('b')!.textContent = f.grab[1];
}
function banner(title: string, sub: string) {
  const b = $('#banner'); b.innerHTML = `<b>${title}</b><span>${sub}</span>`; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}

// ---------------- station animation ----------------
function animateStations(dt: number, repairing: boolean) {
  const rs = st.slots.find(s => s.kind === 'return');
  towTruck.visible = !!rs && rs.vehicle != null;
  if (rs && rs.vehicle != null) {
    const k = 1 - (rs.towT ?? 0) / CFG.towSeconds, park = rs.x + 1.65;
    const x = k < .4 ? park + (1 - k / .4) ** 2 * 7 : k > .55 ? park + ((k - .55) / .45) ** 2 * 9 : park;
    towTruck.position.set(x, 0, rs.z);
  }
  const wash = st.slots.find(s => s.kind === 'wash'), wv = wash?.vehicle != null ? st.vehicles.get(wash.vehicle) : null;
  const scrubbing = performance.now() - lastScrub < 300;
  const bs: THREE.Group[] = stationRefs.wash?.userData.brushes ?? [];
  bs.forEach((b, i) => { b.rotation.y += dt * (wv && wv.dirt > 0 ? (scrubbing ? 14 : 3) : .4) * (i ? -1 : 1); });
  if (scrubbing && wv && Math.random() < .5) spark(wash!.x + (Math.random() - .5) * 1.2, .9, wash!.z + (Math.random() - .5) * .8, 0xbfe9ff);
  const rep = st.slots.find(s => s.kind === 'repair'), plat: THREE.Group | undefined = stationRefs.repair?.userData.platform;
  if (plat) { const goal = rep?.vehicle != null ? .38 : 0; plat.position.y += (goal - plat.position.y) * Math.min(1, dt * 6); }
  if (repairing && rep && Math.random() < .6) spark(rep.x + (Math.random() - .5) * .8, .9, rep.z + .2, 0xffd54d);
}
const sparkGeo = new THREE.SphereGeometry(.06, 8, 6);
const foamGeo = new THREE.SphereGeometry(.11, 8, 6);
function sprayFx() {
  const p = st.player, fx = Math.sin(p.face), fz = Math.cos(p.face);
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(foamGeo, new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true })); scene.add(m);
    const sx = p.x + fx * .5, sz = p.z + fz * .5, spread = (Math.random() - .5) * .8;
    fxs.push({ t: 0, dur: .45, update: k => { m.position.set(sx + (fx * 1.8 + fz * spread) * k, .9 - k * .5, sz + (fz * 1.8 - fx * spread) * k); m.scale.setScalar(.6 + k * 1.4); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; },
      done: () => { scene.remove(m); (m.material as THREE.Material).dispose(); } });
  }
}
function spark(x: number, y: number, z: number, color: number) {
  const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
  m.position.set(x, y, z); scene.add(m);
  const vx = (Math.random() - .5) * 2, vy = 1.5 + Math.random() * 1.5, vz = (Math.random() - .5) * 2;
  fxs.push({ t: 0, dur: .45, update: k => { m.position.set(x + vx * k * .5, y + vy * k * .5 - 2 * k * k * .5, z + vz * k * .5); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; }, done: () => { scene.remove(m); (m.material as THREE.Material).dispose(); } });
}

// ---------------- loop ----------------
let last = performance.now();
function frameLoop(now: number) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  let repairing = false;
  if (running) {
    const { mx, mz } = readMove();
    const cd0 = st.player.dashCd;
    tick(st, dt, { mx, mz, dash: dashQueued }); dashQueued = false;
    if (st.player.dashCd > cd0) sfx.play('dash');
    const spraying = useHeld && useHold(st, dt);
    const rp = target(st), rv = rp?.vehicle != null ? st.vehicles.get(rp.vehicle) : null;
    if (!st.player.held && rp?.kind === 'repair' && rv && performance.now() - lastScrub < 250) repairing = true; // sparks only on a vehicle
    if ((repairing || spraying) && (hapticT -= dt) <= 0) { buzz(8); hapticT = .15; }
    if (spraying && (sprayT -= dt) <= 0) { sfx.play('spray'); sprayT = .14; }
    if (useHeld && st.player.held?.type === 'tool') sprayFx();
    for (const e of st.events) handleEvent(e);
    st.events.length = 0;
    if (st.over) endGame();
  }
  for (let i = fxs.length - 1; i >= 0; i--) { const f = fxs[i]; f.t += dt; const k = Math.min(1, f.t / f.dur); f.update(k); if (k >= 1) { f.done(); fxs.splice(i, 1); } }
  animateStations(dt, repairing);
  syncGuide(t);
  syncVehicles(t, repairing);
  syncBayRings();
  syncTickets();
  const left = Math.max(0, Math.ceil(st.duration - st.time));
  hud.timer.textContent = st.tutorial ? `Học việc ${Math.min(st.served + 1, TUTORIAL_ORDERS)}/${TUTORIAL_ORDERS}` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  hud.timer.parentElement!.classList.toggle('warn', left < 20 && running);
  hud.score.textContent = String(Math.round(st.score));
  hud.combo.textContent = `×${[1, 1.5, 2, 3, 5][Math.min(st.combo, 4)]}`;
  hud.combo.parentElement!.classList.toggle('hot', st.combo >= 2);
  hud.hint.textContent = running ? guide(st)?.text ?? '' : '';
  hud.hint.style.opacity = hud.hint.textContent ? '1' : '0';
  // dash cooldown ring on the LƯỚT button
  const cd = st.player.dashCd / CFG.dashCooldown;
  dashBtn.style.setProperty('--cd', `${cd * 360}deg`); dashBtn.classList.toggle('cooling', cd > 0);
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) hud.toast.classList.remove('show'); }
  renderer.render(scene, camera);
  requestAnimationFrame(frameLoop);
}
addEventListener('keydown', e => { if ((e.code === 'KeyE' || e.code === 'KeyK') && !e.repeat) lastScrub = performance.now(); });
$('#btn-use').addEventListener('pointerdown', () => { lastScrub = performance.now(); });

// ---------------- levels, start / end ----------------
const startEl = $('#start'), endEl = $('#end');
const SAVE_KEY = 'overcharged.stars.v1';
function loadStars(): number[] { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '[]'); } catch { return []; } }
function saveStars(v: number[]) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(v)); } catch { /* private mode */ } }
let best = loadStars(), unlockAll = new URLSearchParams(location.search).has('all');
let chosen = 0;
const unlocked = (i: number) => unlockAll || i === 0 || (best[i - 1] ?? 0) >= 1;
function renderLevels() {
  const list = $('#levels');
  list.innerHTML = LEVELS.map((L, i) => `<button class="lv ${i === chosen ? 'sel' : ''} ${unlocked(i) ? '' : 'locked'}" data-i="${i}">
    <b>${L.id}</b><span>${L.name}</span><i>${unlocked(i) ? Array.from({ length: MAX_STARS }, (_, k) => k < (best[i] ?? 0) ? '★' : '☆').join('') : '🔒'}</i></button>`).join('');
  list.querySelectorAll<HTMLButtonElement>('.lv').forEach(b => b.onclick = () => { const i = +b.dataset.i!; if (!unlocked(i)) return; chosen = i; renderLevels(); });
  const L = LEVELS[chosen];
  const items = L.newItems.map(it => `<li><img src="${icons['i:' + it]}" alt=""><span><b>${ITEM_NAME[it]}</b>${ITEM_USE[it]}</span></li>`).join('');
  const dests = L.dests.map(d => `<span class="dchip" style="background:${DEST_COLOR[d]}">${DEST_EMOJI[d]} ${DEST_NAME[d]}</span>`).join('');
  $('#level-info').innerHTML = `<div class="lvname">Màn ${L.id} · ${L.name}</div><div class="lvsub">${L.sub}${L.rain ? ' 🌧️' : ''}${L.tet ? ' 🧧' : ''}</div>
    <div class="dests">${dests}</div><div class="newh">${chosen === 0 ? 'Đồ gắn' : 'Món mới'}</div><ul class="howto">${items}</ul>
    ${chosen === 0 ? '<p class="small">3 đơn đầu là <b>học việc</b>: cứ theo mũi tên vàng.</p>' : `<p class="small">${L.stars[0]} điểm = 1 sao, mở màn sau · ${L.stars[4]} điểm = 5 sao</p>`}`;
  $('#unlock-all').style.display = unlockAll ? 'none' : '';
}
function startGame(levelIndex = chosen) {
  chosen = levelIndex;
  for (const id of [...views.keys()]) disposeView(id);
  for (const e of ticketEls.values()) e.remove(); ticketEls.clear();
  st = createState(Date.now(), levelIndex); rebuildWorld();
  running = true; last = performance.now();
  startEl.classList.add('hide'); endEl.classList.add('hide');
  unlockAudio(); sfx.play('start');
  if (levelIndex > 0) banner(`Màn ${st.level.id} · ${st.level.name}`, st.level.sub);
}
function endGame() {
  running = false;
  const n = stars(st.score, st.level), i = LEVELS.indexOf(st.level);
  if (n > (best[i] ?? 0)) { best[i] = n; saveStars(best); }
  $('#end-stars').innerHTML = Array.from({ length: MAX_STARS }, (_, k) => `<span class="${k < n ? 'on' : ''}" style="animation-delay:${k * .12}s">★</span>`).join('');
  const nextAt = st.level.stars[n];
  $('#end-next-star').textContent = n < MAX_STARS ? `Thêm ${Math.ceil(nextAt - st.score)} điểm nữa để được ${n + 1} sao` : 'Tuyệt đối! Đủ 5 sao 🎉';
  $('#end-score').textContent = String(Math.round(st.score));
  $('#end-stats').textContent = `${st.served} chuyến hoàn thành · ${st.missed} chuyến bị hủy`;
  const next = i + 1 < LEVELS.length && unlocked(i + 1);
  $('#btn-next').style.display = next ? '' : 'none';
  $('#end-kicker').textContent = `HẾT CA · MÀN ${st.level.id}`;
  endEl.classList.remove('hide');
  sfx.play(endSound(n));
}
$('#btn-start').addEventListener('click', () => startGame());
$('#btn-again').addEventListener('click', () => startGame(LEVELS.indexOf(st.level)));
$('#btn-next').addEventListener('click', () => startGame(LEVELS.indexOf(st.level) + 1));
$('#btn-menu').addEventListener('click', () => { endEl.classList.add('hide'); startEl.classList.remove('hide'); renderLevels(); });
$('#unlock-all').addEventListener('click', e => { e.preventDefault(); unlockAll = true; renderLevels(); });
$('#mute').addEventListener('click', e => { e.stopPropagation(); const m = sfx.toggleMuted(); if (!m) sfx.unlock(); syncMute(); });
syncMute();
renderLevels();
requestAnimationFrame(frameLoop);
(window as unknown as { __game: () => State }).__game = () => st;
