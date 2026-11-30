// @ts-nocheck — procedural chibi art kit (loosely typed on purpose; gameplay logic lives in sim.ts).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const P = {
  teal: 0x2ccbb8, tealDeep: 0x17a394, tealLight: 0xa6f2e6, cream: 0xfff3df, skin: 0xffdcc2, skin2: 0xf0bb92,
  hairDark: 0x3d2c33, hairBrown: 0x8c5532, hairBlack: 0x262433, pink: 0xff8fb1, red: 0xff5d6c, orange: 0xff9a4a,
  yellow: 0xffd54d, gold: 0xffc94a, navy: 0x34406a, white: 0xffffff, glass: 0x8fd0ff, tire: 0x3b3b4c,
  steel: 0xd3dce4, mud: 0xa8743f, green: 0x6fd67a, purple: 0xa78bfa, blue: 0x5ab8ff, wood: 0xe8b07a, grey: 0x9aa3b5,
  eye: 0x2a2236,
};

const cache = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (cache.has(k)) return cache.get(k);
  const { rough = .55, gloss = 0, emissive = 0, opacity = 1, metal = 0 } = o;
  const m = gloss
    ? new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: gloss, clearcoatRoughness: .2, emissive })
    : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive });
  if (opacity < 1) { m.transparent = true; m.opacity = opacity; m.depthWrite = false; }
  cache.set(k, m);
  return m;
}
const geoCache = new Map();
const sphereGeo = () => geoCache.get('s') ?? (geoCache.set('s', new THREE.SphereGeometry(1, 32, 24)), geoCache.get('s'));

export const G = () => new THREE.Group();
export function put(p, m, x = 0, y = 0, z = 0) { m.position.set(x, y, z); p.add(m); return m; }
export function ball(p, c, x, y, z, sx, sy = sx, sz = sx, o) { const m = put(p, new THREE.Mesh(sphereGeo(), mat(c, o)), x, y, z); m.scale.set(sx, sy, sz); return m; }
export function rbox(p, c, x, y, z, w, h, d, r = .1, o) { return put(p, new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, Math.min(w, h, d) * .49)), mat(c, o)), x, y, z); }
export function cap(p, c, x, y, z, r, len, o) { return put(p, new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 18), mat(c, o)), x, y, z); }
export function cyl(p, c, x, y, z, rt, rb, h, o, seg = 28) { return put(p, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c, o)), x, y, z); }
export function torus(p, c, x, y, z, r, t, o, arc = Math.PI * 2) { return put(p, new THREE.Mesh(new THREE.TorusGeometry(r, t, 14, 36, arc), mat(c, o)), x, y, z); }
export function cone(p, c, x, y, z, r, h, o, seg = 24) { return put(p, new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(c, o)), x, y, z); }
function dome(p, c, x, y, z, sx, sy, sz, theta = 1.3, o) {
  const m = put(p, new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, theta), mat(c, o)), x, y, z);
  m.scale.set(sx, sy, sz); m.material.side = THREE.DoubleSide; return m;
}
export function finish(root) { root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return root; }

// ---------------- characters ----------------
function face(head, R, { glasses = false, happy = true } = {}) {
  for (const s of [-1, 1]) {
    ball(head, P.eye, s * .125, -.02, R * .9, .058, .08, .035, { rough: .2, gloss: 1 });
    ball(head, P.white, s * .125 + .02, .012, R * .9 + .028, .02, .024, .01, { emissive: 0xffffff });
    ball(head, P.white, s * .125 - .012, -.045, R * .9 + .026, .01, .012, .008, { emissive: 0xffffff });
    ball(head, P.pink, s * .215, -.1, R * .78, .06, .034, .02, { opacity: .7 });
    if (glasses) { const t = torus(head, P.navy, s * .125, -.02, R * .96, .085, .014); }
  }
  if (glasses) rbox(head, P.navy, 0, -.01, R * .98, .08, .02, .02, .01);
  const mouth = torus(head, 0x8a3b45, 0, -.11, R * .9, .035, .012, {}, Math.PI);
  mouth.rotation.z = Math.PI;
  if (!happy) mouth.rotation.z = 0;
}

export function chibi(o = {}) {
  const { shirt = P.teal, pants = P.navy, skin = P.skin, hair = P.hairDark, style = 'spiky', hatColor = null,
    accent = P.yellow, pose = 'idle', glasses = false, shoes = 0xf4f4f8, tie = null, collar = P.white } = o;
  const g = G();
  const body = G(); g.add(body);
  // legs + shoes
  for (const s of [-1, 1]) {
    cap(body, pants, s * .1, .14, 0, .085, .08);
    ball(body, shoes, s * .1, .05, .04, .1, .07, .13);
  }
  // torso (bean)
  ball(body, shirt, 0, .38, 0, .25, .23, .21);
  torus(body, collar, 0, .55, 0, .11, .035).rotation.x = Math.PI / 2;
  if (tie) { rbox(body, tie, 0, .44, .2, .06, .14, .03, .02); }
  else rbox(body, accent, .1, .45, .19, .08, .06, .02, .02); // name tag
  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = G(); sh.position.set(s * .23, .5, 0); body.add(sh);
    cap(sh, shirt, 0, -.09, 0, .075, .1);
    ball(sh, skin, 0, -.2, 0, .075);
    arms.push({ sh, s });
  }
  // head
  const head = G(); head.position.set(0, .88, 0); body.add(head);
  const R = .34;
  ball(head, skin, 0, 0, 0, .37, R, R);
  for (const s of [-1, 1]) ball(head, skin, s * .36, -.03, 0, .06, .075, .05);
  face(head, R, { glasses });
  // hair styles
  const cap1 = dome(head, hair, 0, .0, -.02, .39, .37, .375, 1.22); cap1.rotation.x = -.55;
  if (style === 'spiky') {
    for (const [x, z, rz, rx] of [[-.15, .05, .5, .2], [0, .08, 0, .35], [.15, .05, -.5, .2], [-.08, -.12, .3, -.3], [.1, -.12, -.3, -.3]]) {
      const c = cone(head, hair, x, .33, z, .09, .2); c.rotation.set(rx, 0, rz);
    }
    for (const x of [-.14, 0, .14]) ball(head, hair, x, .2, .24, .1, .07, .08);
  } else if (style === 'bun') {
    ball(head, hair, 0, .36, -.1, .14);
    torus(head, P.pink, 0, .3, -.1, .1, .03).rotation.x = Math.PI / 2;
    for (const x of [-.2, -.07, .07, .2]) ball(head, hair, x, .19, .25, .1, .07, .08);
    for (const s of [-1, 1]) ball(head, hair, s * .33, -.12, .05, .06, .14, .07);
  } else if (style === 'ponytail') {
    const t = cap(head, hair, 0, -.05, -.42, .09, .22); t.rotation.x = .5;
    torus(head, accent, 0, .1, -.34, .07, .025).rotation.x = .3;
    for (const x of [-.16, 0, .16]) ball(head, hair, x, .2, .25, .11, .07, .08);
  } else if (style === 'headband') {
    const band = torus(head, P.red, 0, .14, 0, .355, .035); band.rotation.x = Math.PI / 2 + .25;
    for (const x of [-.12, .12]) ball(head, hair, x, .28, .18, .12, .08, .1);
  } else if (style === 'side') {
    ball(head, hair, -.1, .22, .2, .2, .08, .12).rotation.z = .3;
  }
  if (hatColor) {
    const h = dome(head, hatColor, 0, .06, 0, .39, .34, .39, 1.45); h.rotation.x = -.12;
    const brim = cyl(head, hatColor, 0, .12, .3, .2, .2, .03); brim.scale.z = .9; brim.rotation.x = .12;
    ball(head, P.white, 0, .3, .26, .05, .05, .02, { emissive: 0x333333 });
  }
  if (o.straw) { cyl(head, 0xf2d08a, 0, .23, 0, .52, .52, .03); dome(head, 0xf2d08a, 0, .23, 0, .3, .2, .3, 1.6); torus(head, P.red, 0, .25, 0, .29, .025).rotation.x = Math.PI / 2; }
  if (o.nonla) { const c = cone(head, 0xf3dca0, 0, .38, 0, .62, .34); torus(head, 0xe3c27a, 0, .22, 0, .6, .015).rotation.x = Math.PI / 2; }

  // poses
  const [L, Rt] = arms;
  const set = (a, x, z) => { a.sh.rotation.x = x; a.sh.rotation.z = a.s * z; };
  if (pose === 'idle') { set(L, 0, .35); set(Rt, 0, .35); }
  if (pose === 'wave') { set(L, 0, .35); set(Rt, 0, 2.5); }
  if (pose === 'carry') { set(L, -1.35, .12); set(Rt, -1.35, .12); }
  if (pose === 'run') { set(L, .8, .3); set(Rt, -.8, .3); body.rotation.x = .12; body.children[0].rotation.x = .5; }
  if (pose === 'scrub') { set(L, -.6, .25); set(Rt, -1.5, -.15); body.rotation.x = .15; }
  if (pose === 'dash') { set(L, .9, .5); set(Rt, .9, .5); body.rotation.x = .35; }
  g.userData = { head, body, arms };
  return finish(g);
}

export const STAFF = {
  ti: () => chibi({ shirt: P.teal, hair: P.hairDark, style: 'spiky', hatColor: null, accent: P.yellow }),
  na: () => chibi({ shirt: P.teal, hair: P.hairBrown, style: 'bun', accent: P.pink, skin: 0xffe1cc }),
  hung: () => chibi({ shirt: P.teal, hair: P.hairBlack, style: 'headband', accent: P.orange, skin: P.skin2 }),
  thao: () => chibi({ shirt: P.teal, hair: 0x5a3a6e, style: 'ponytail', accent: P.purple, glasses: true }),
};

// ---------------- animals & cargo ----------------
export function dog() {
  const g = G(); const fur = 0xf2b85a, light = 0xfff0d2;
  ball(g, fur, 0, .3, -.08, .22, .19, .28);
  for (const s of [-1, 1]) for (const z of [-.22, .08]) cap(g, fur, s * .11, .1, z, .06, .06);
  const head = G(); head.position.set(0, .55, .16); g.add(head);
  ball(head, fur, 0, 0, 0, .26, .23, .23);
  ball(head, light, 0, -.07, .17, .12, .09, .08);
  ball(head, P.eye, 0, -.02, .25, .04, .03, .03, { gloss: 1, rough: .2 });
  for (const s of [-1, 1]) {
    const e = cone(head, 0xd99a3c, s * .15, .2, -.02, .08, .16); e.rotation.z = -s * .35;
    ball(head, P.eye, s * .1, .05, .2, .04, .055, .025, { gloss: 1, rough: .2 });
    ball(head, P.white, s * .1 + .012, .07, .222, .013, .015, .008, { emissive: 0xffffff });
    ball(head, P.pink, s * .17, -.05, .17, .04, .025, .02, { opacity: .7 });
  }
  torus(g, P.red, 0, .44, .1, .13, .03).rotation.x = Math.PI / 2 - .4;
  ball(g, P.yellow, 0, .38, .22, .035);
  const tail = torus(g, fur, 0, .45, -.34, .08, .04, {}, Math.PI * 1.5); tail.rotation.y = Math.PI / 2;
  return finish(g);
}
export function chicken() {
  const g = G();
  ball(g, P.white, 0, .25, 0, .22, .21, .22);
  for (const [x, y, z, s] of [[0, .5, .02, .055], [0, .52, -.05, .05], [0, .49, .08, .045]]) ball(g, P.red, x, y, z, s);
  const beak = cone(g, P.orange, 0, .27, .23, .045, .09); beak.rotation.x = Math.PI / 2;
  ball(g, P.red, 0, .2, .2, .03, .05, .02);
  for (const s of [-1, 1]) {
    ball(g, P.eye, s * .08, .33, .18, .025, .035, .02, { gloss: 1 });
    ball(g, P.white, s * .08 + .008, .345, .195, .008, .009, .005, { emissive: 0xffffff });
    ball(g, 0xf2f2f7, s * .2, .24, -.02, .06, .1, .13);
    cyl(g, P.orange, s * .07, .03, 0, .015, .015, .08);
  }
  ball(g, P.white, 0, .3, -.22, .07, .1, .06);
  return finish(g);
}
export function duckling() {
  const g = G();
  ball(g, P.yellow, 0, .2, 0, .19, .17, .21);
  ball(g, P.yellow, 0, .4, .07, .15);
  rbox(g, P.orange, 0, .37, .22, .12, .04, .1, .02);
  for (const s of [-1, 1]) {
    ball(g, P.eye, s * .06, .43, .19, .022, .032, .018, { gloss: 1 });
    ball(g, P.white, s * .06 + .007, .445, .203, .007, .008, .005, { emissive: 0xffffff });
    ball(g, P.pink, s * .1, .38, .17, .03, .018, .01, { opacity: .7 });
    ball(g, 0xf7c93b, s * .17, .2, -.03, .05, .08, .11);
  }
  return finish(g);
}
export function parcel() {
  const g = G(); rbox(g, 0xd99a5b, 0, .25, 0, .55, .45, .48, .07);
  rbox(g, 0xfff1cf, 0, .47, 0, .14, .02, .5, .01); rbox(g, P.white, -.12, .27, .245, .16, .1, .01, .02);
  return finish(g);
}
export function vegBox(full = true) {
  const g = G(); rbox(g, 0xfafcff, 0, .2, 0, .7, .4, .5, .08);
  if (!full) { rbox(g, 0xdfe8f2, 0, .405, 0, .58, .02, .38, .01); return finish(g); }
  for (const [x, z, c, s] of [[-.2, -.06, 0x5fbf4f, .14], [.05, .08, 0x7fd05a, .15], [.22, -.08, 0xff6b4f, .11], [-.02, -.12, 0xb4e06a, .12]]) ball(g, c, x, .44, z, s, s * 1.1, s);
  const c = cone(g, P.orange, -.22, .5, .14, .05, .3); c.rotation.z = 1.0; ball(g, P.green, -.36, .57, .14, .05);
  return finish(g);
}

// ---------------- vehicles ----------------
function wheel(g, x, y, z, r, w) {
  const t = cyl(g, P.tire, x, y, z, r, r, w, { rough: .8 }); t.rotation.z = Math.PI / 2;
  const tr = torus(g, P.tire, x, y, z, r * .82, r * .2, { rough: .8 }); tr.rotation.y = Math.PI / 2;
  const h = cyl(g, P.steel, x + Math.sign(x) * (w / 2), y, z, r * .55, r * .55, .03, { metal: .3, rough: .3 }); h.rotation.z = Math.PI / 2;
  ball(g, P.white, x + Math.sign(x) * (w / 2 + .02), y, z, r * .2, r * .2, r * .1);
}
export function car(o = {}) {
  const { body = P.teal, len = 1.45, wid = 1.05, h = .42, cab = .44, roof = body, sign = false, rails = false, stripe = null,
    wheelR = .26, flat = false, round = .2, cabLen = .6, roofGloss = .8 } = o;
  const g = G();
  const base = wheelR + .02;
  rbox(g, body, 0, base + h / 2, 0, wid, h, len, round, { gloss: .8, rough: .35 });
  rbox(g, 0x2a3348, 0, base + .04, 0, wid * .9, .1, len * .92, .05);
  if (stripe) rbox(g, stripe, 0, base + h * .45, 0, wid + .02, .07, len * .85, .03, { gloss: .6 });
  const cz = -len * .08, cy = base + h + cab / 2 - .08;
  rbox(g, roof, 0, cy, cz, wid * .84, cab, len * cabLen, round, { gloss: roofGloss, rough: .35 });
  // glass band (windshield + sides)
  rbox(g, P.glass, 0, cy - .02, cz + .01, wid * .86, cab * .55, len * (cabLen - .1), .12, { gloss: 1, rough: .1 });
  rbox(g, P.glass, 0, cy - .02, cz + len * cabLen * .47, wid * .7, cab * .5, .05, .02, { gloss: 1, rough: .1 }).rotation.x = -.35;
  for (const s of [-1, 1]) {
    ball(g, 0xfff6d8, s * wid * .3, base + h * .6, len / 2 - .01, .1, .1, .05, { emissive: 0x7a6a30, gloss: 1 });
    ball(g, P.red, s * wid * .34, base + h * .62, -len / 2 + .01, .08, .06, .03, { emissive: 0x551111 });
    for (const z of [-len * .3, len * .3]) wheel(g, s * (wid / 2 - .02), flat && s === 1 && z > 0 ? wheelR * .75 : wheelR, z, flat && s === 1 && z > 0 ? wheelR * .9 : wheelR, .2);
  }
  rbox(g, P.white, 0, base + .1, len / 2 + .01, wid * .7, .1, .06, .04);
  rbox(g, P.white, 0, base + .1, -len / 2 - .01, wid * .7, .1, .06, .04);
  if (sign) { rbox(g, P.yellow, 0, cy + cab / 2 + .06, cz, .38, .12, .16, .05, { emissive: 0x443300 }); }
  if (rails) for (const s of [-1, 1]) cap(g, P.steel, s * wid * .37, cy + cab / 2 + .04, cz, .03, len * cabLen * .8).rotation.x = Math.PI / 2;
  if (flat) g.rotation.z = -.06;
  return finish(g);
}
/** VF 5: small rounded teal hatchback with the yellow roof light — reads as a "teal bean with a yellow dot" from above. */
export const VF5_SHAPE = { len: 1.32, wid: 1.0, h: .4, cab: .44, round: .26, cabLen: .58, wheelR: .26 };
export const vf5 = (o) => car({ ...VF5_SHAPE, sign: true, ...o });
export const vf8 = (o) => car({ len: 1.65, wid: 1.1, h: .45, roof: P.white, ...o });
/** VF 9: big boxy pearl-white 3-row SUV, dark panoramic roof + roof rails, teal Xanh SM stripe — "long white block, black roof" from above. */
export const VF9_SHAPE = { len: 1.95, wid: 1.2, h: .52, cab: .5, round: .12, cabLen: .7, wheelR: .3 };
export const vf9 = (o) => car({ ...VF9_SHAPE, body: 0xf4f6f8, roof: 0x2a3348, roofGloss: 1, rails: true, stripe: P.teal, ...o });
export function scooter(o = {}) {
  const { color = P.teal, flat = false } = o;
  const g = G();
  for (const [z, f] of [[-.42, false], [.42, flat]]) { const r = f ? .14 : .19; wheel(g, 0, r, z, r, .14); }
  ball(g, color, 0, .4, -.12, .2, .2, .38, { gloss: .8, rough: .35 });
  rbox(g, color, 0, .5, .3, .34, .55, .14, .07, { gloss: .8, rough: .35 }).rotation.x = -.2;
  rbox(g, 0x2a3348, 0, .32, .08, .3, .05, .5, .02);
  rbox(g, 0x3a3550, 0, .6, -.18, .28, .08, .42, .04);
  ball(g, 0xfff6d8, 0, .72, .37, .09, .09, .05, { emissive: 0x7a6a30, gloss: 1 });
  const bar = cap(g, P.steel, 0, .84, .3, .03, .5); bar.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) ball(g, 0x3a3550, s * .28, .84, .3, .05, .04, .04);
  if (flat) g.rotation.z = -.06;
  return finish(g);
}
export function towTruck() {
  const g = G();
  rbox(g, P.orange, 0, .62, .55, 1.05, .7, .72, .2, { gloss: .8, rough: .35 });
  rbox(g, P.glass, 0, .78, .78, .9, .3, .28, .1, { gloss: 1, rough: .1 });
  rbox(g, 0x5c6478, 0, .42, -.4, 1.05, .2, 1.2, .08);
  rbox(g, P.yellow, 0, .55, -.4, 1.08, .06, 1.2, .03);
  const arm = cap(g, P.yellow, 0, 1.0, -.55, .07, .8); arm.rotation.x = -.9;
  torus(g, 0x5c6478, 0, .75, -1.05, .08, .025);
  ball(g, P.red, 0, 1.02, .55, .09, .07, .09, { emissive: 0x991111 });
  for (const s of [-1, 1]) for (const z of [-.6, .55]) wheel(g, s * .5, .26, z, .26, .2);
  return finish(g);
}
/**
 * Mud splats. Spot = [x, y, z, size, axis?]: axis 'y' (default) lies flat on a top surface,
 * 'x' sticks to a side panel. Each splat = light rim + dark core + a few droplets, so it reads
 * as dirt (not a sticker) even from the high top-down camera.
 */
const MUD = 0x8a5a2b, MUD_DARK = 0x553515;
export function mud(v, spots) {
  for (const [x, y, z, s, axis = 'y'] of spots) {
    const sp = G(); sp.position.set(x, y, z); v.add(sp);
    const flat = (r, t) => (axis === 'x' ? [t, r, r] : [r, t, r]);
    const [a, b, c] = flat(s * 1.3, s * .32); ball(sp, MUD, 0, 0, 0, a, b, c, { rough: 1 });
    const [d, e, f] = flat(s * .7, s * .36); ball(sp, MUD_DARK, axis === 'x' ? .01 * Math.sign(x) : 0, axis === 'x' ? -s * .15 : .02, s * .2, d, e, f, { rough: 1 });
    for (let i = 0; i < 3; i++) {
      const ang = i * 2.1 + s * 10, r = s * 1.55, q = s * .22;
      if (axis === 'x') ball(sp, MUD, 0, Math.sin(ang) * r, Math.cos(ang) * r, q * .6, q, q, { rough: 1 });
      else ball(sp, MUD, Math.sin(ang) * r, 0, Math.cos(ang) * r, q, q * .6, q, { rough: 1 });
    }
  }
  return v;
}
/** Mud spots fitted to a car() shape: roof + bonnet + boot (seen from above) and side skirts / wheel arches. */
export function carMudSpots(o) {
  const { len, wid, h, cab, cabLen, wheelR } = o;
  const base = wheelR + .02, top = base + h, cz = -len * .08, roofY = base + h + cab - .08, cabHalf = len * cabLen / 2;
  const side = wid / 2 + .01, low = base + h * .3;
  return [
    [-wid * .18, roofY + .01, cz + cabHalf * .45, .15], [wid * .2, roofY + .01, cz - cabHalf * .4, .17],                    // roof
    [wid * .22, top + .01, len / 2 - .17, .14], [-wid * .25, top + .01, len / 2 - .28, .12],                                // bonnet
    [wid * .1, top + .01, -len / 2 + .12, .12],                                                                               // boot
    [side, low, len * .3, .13, 'x'], [side, low + .06, -len * .05, .12, 'x'], [-side, low, -len * .3, .13, 'x'], [-side, low + .05, len * .12, .12, 'x'], // skirts / arches
    [-side, low + .1, len * .38, .1, 'x'], [side, low + .1, -len * .36, .1, 'x'],
  ];
}
export function smoke(v, y = 1.3) {
  for (const [x, yy, z, s] of [[.1, y, .1, .22], [.28, y + .32, 0, .17], [.05, y + .6, -.05, .12]]) ball(v, 0xb9c0cc, x, yy, z, s, s, s, { opacity: .85, rough: 1 });
  return v;
}

// ---------------- items ----------------
export function helmet() { const g = G(); dome(g, P.red, 0, .05, 0, .28, .26, .3, 1.6, { gloss: .8, rough: .3 }); rbox(g, 0x5a7cc8, 0, .14, .22, .34, .12, .07, .05, { gloss: 1, rough: .1 }); rbox(g, P.white, 0, .3, 0, .06, .03, .4, .015); return finish(g); }
export function insurance() {
  const g = G(); const c = rbox(g, P.white, 0, .25, 0, .5, .36, .08, .06); c.rotation.x = -.2;
  const sh = G(); sh.position.set(0, .27, .06); sh.rotation.x = -.2; g.add(sh);
  rbox(sh, P.teal, 0, 0, 0, .2, .2, .04, .08, { gloss: .6 }); ball(sh, P.white, -.035, .02, .03, .04, .04, .015); ball(sh, P.white, .035, .02, .03, .04, .04, .015); const t = cone(sh, P.white, 0, -.035, .03, .055, .07, {}, 3); t.rotation.z = Math.PI;
  return finish(g);
}
export function petCarrier(full = true) {
  // brown carrier (deeper/redder than vehicle mud so it never reads as "dirty")
  const BODY = 0x8a5a3b, DOOR = 0x4e3122, HANDLE = 0xd9b07e;
  const g = G(); rbox(g, BODY, 0, .3, 0, .6, .5, .7, .18, { gloss: .5 });
  rbox(g, DOOR, 0, .3, .35, .36, .32, .03, .08);
  for (const x of [-.1, 0, .1]) cap(g, P.steel, x, .3, .37, .015, .25);
  rbox(g, HANDLE, 0, .6, 0, .25, .06, .12, .03);
  if (!full) return finish(g);
  const d = dog(); d.scale.setScalar(.48); d.position.set(0, .12, .12); g.add(d);
  return finish(g);
}
export function coop(full = true) {
  const g = G(); rbox(g, P.wood, 0, .05, 0, .8, .1, .62, .04);
  rbox(g, 0xd9965f, 0, .72, 0, .84, .08, .66, .04);
  for (const x of [-.36, -.18, 0, .18, .36]) cap(g, 0xf3c48d, x, .38, .3, .025, .58);
  for (const x of [-.38, .38]) for (const z of [-.28, .28]) cap(g, P.wood, x, .38, z, .04, .58);
  if (!full) return finish(g);
  const c = chicken(); c.scale.setScalar(.8); c.position.set(-.16, .1, -.02); g.add(c);
  const d = duckling(); d.scale.setScalar(.85); d.position.set(.18, .1, .04); d.rotation.y = -.4; g.add(d);
  return finish(g);
}
export function battery(dead = false) {
  const g = G(); rbox(g, 0x3c4a6b, 0, .22, 0, .48, .4, .32, .08, { gloss: .5 });
  rbox(g, dead ? P.red : P.green, 0, .44, 0, .36, .05, .24, .02, { emissive: dead ? 0x440000 : 0x114411 });
  for (const s of [-1, 1]) cyl(g, s > 0 ? P.red : 0x222233, s * .14, .47, 0, .04, .04, .06);
  const b = rbox(g, P.yellow, 0, .24, .165, .08, .16, .01, .01); b.rotation.z = .3;
  return finish(g);
}
export function spareTire() { const g = G(); const t = torus(g, P.tire, 0, .3, 0, .2, .1, { rough: .8 }); cyl(g, P.steel, 0, .3, 0, .12, .12, .1, { metal: .3, rough: .3 }).rotation.x = Math.PI / 2; ball(g, P.white, 0, .3, .06, .04, .04, .02); return finish(g); }
export function wrench() { const g = G(); const h = cap(g, P.steel, 0, .06, 0, .05, .5, { metal: .4, rough: .3 }); h.rotation.x = Math.PI / 2; h.rotation.z = .5; torus(g, P.steel, -.15, .06, .3, .09, .04, { metal: .4, rough: .3 }, Math.PI * 1.5).rotation.x = Math.PI / 2; const grip = cap(g, P.orange, .1, .06, -.17, .06, .18); grip.rotation.x = Math.PI / 2; grip.rotation.z = .5; return finish(g); }

// ---------------- stations ----------------
export function textTex(lines, { bg = '#2ccbb8', fg = '#fff', w = 512, h = 160, radius = 60 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, w, h, radius); x.fill();
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach(([t, s], i) => { x.font = `800 ${s}px 'Baloo 2', 'Nunito', system-ui`; x.fillText(t, w / 2, h / (lines.length + 1) * (i + 1) + 4); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function sign(p, lines, x, y, z, w, h, opt) { const m = put(p, new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTex(lines, opt), transparent: true })), x, y, z); return m; }
function pad(g, color, w, d) { rbox(g, color, 0, .03, 0, w, .06, d, .03, { rough: .9 }); }

export function counter() {
  const g = G(); pad(g, 0xeadcc8, 2.2, 1.5);
  rbox(g, 0xf7f1e8, 0, .85, -.45, 2.1, 1.7, .4, .18);
  rbox(g, 0x8a9bc0, 0, .65, -.24, 1.5, 1.15, .06, .05);
  for (let i = 0; i < 6; i++) rbox(g, 0xa9b7d6, 0, .2 + i * .18, -.2, 1.48, .05, .03, .02);
  sign(g, [['QUẦY XE', 84]], 0, 1.5, -.24, 1.3, .4);
  rbox(g, P.orange, .75, .38, .25, .42, .76, .36, .14, { gloss: .5 });
  ball(g, P.red, .75, .82, .25, .1, .06, .1, { emissive: 0x661111, gloss: 1 });
  return finish(g);
}
export function washBay() {
  const g = G(); rbox(g, 0x7cc9ff, 0, .1, 0, 2.1, .2, 2.1, .25, { gloss: .5 });
  rbox(g, 0xb8ecff, 0, .19, 0, 1.85, .04, 1.85, .2, { gloss: 1, rough: .05 });
  for (const s of [-1, 1]) { cap(g, 0xd8e2ee, s * 1.02, .75, -.55, .05, 1.2); const r = cap(g, s > 0 ? P.pink : P.blue, s * .85, .7, -.55, .2, .7, { rough: .9 }); }
  for (const [x, z, s] of [[-.6, .55, .16], [.5, .6, .2], [.72, -.25, .13], [-.2, .75, .1]]) ball(g, P.white, x, .32, z, s, s, s, { opacity: .9, gloss: 1, rough: .1 });
  return finish(g);
}
export function charger() {
  const g = G(); pad(g, 0xd8f5dc, 1.5, 1.5);
  rbox(g, P.teal, 0, .85, -.5, .55, 1.7, .42, .2, { gloss: .7, rough: .35 });
  rbox(g, 0x183248, 0, 1.2, -.28, .4, .45, .02, .08, { gloss: 1, rough: .1 });
  sign(g, [['⚡', 110]], 0, 1.2, -.265, .34, .38, { bg: '#183248', fg: '#ffd54d', w: 200, h: 220, radius: 40 });
  rbox(g, P.white, 0, .45, -.28, .3, .1, .03, .04);
  const cable = torus(g, 0x2f3346, .32, .62, -.32, .28, .035, {}, Math.PI); cable.rotation.y = Math.PI / 2;
  return finish(g);
}
export function lift() {
  const g = G(); pad(g, 0xfff0c2, 2.1, 1.7);
  rbox(g, 0xc9d3de, 0, .22, 0, 1.5, .14, .8, .06, { gloss: .3 });
  for (const s of [-1, 1]) cyl(g, P.yellow, s * .62, .1, 0, .07, .07, .2);
  for (let i = 0; i < 6; i++) rbox(g, i % 2 ? 0x3b3b4c : P.yellow, -.85 + i * .34, .07, .78, .32, .03, .1, .02);
  rbox(g, 0xd9a877, .95, .75, -.65, .5, 1.3, .1, .06);
  const w = wrench(); w.scale.setScalar(.75); w.rotation.x = Math.PI / 2; w.position.set(.95, .85, -.57); g.add(w);
  return finish(g);
}
export function shelf() {
  const g = G();
  const items = [helmet, insurance, vegBox, petCarrier];
  [[-.52, -.3], [.52, -.3], [-.52, .52], [.52, .52]].forEach(([x, z], i) => {
    rbox(g, P.wood, x, .22, z, .95, .44, .7, .1);
    const it = items[i](); it.scale.setScalar(.6); it.position.set(x, .44, z); g.add(it);
  });
  return finish(g);
}
export function gate(label, emoji, color = '#2ccbb8') {
  const g = G(); pad(g, new THREE.Color(color).lerp(new THREE.Color('#ffffff'), .72).getHex(), 2.1, 1.3);
  for (const s of [-1, 1]) { cap(g, P.white, s * .98, .75, -.35, .07, 1.35); ball(g, P.yellow, s * .98, 1.55, -.35, .1, .1, .1, { emissive: 0x554400, gloss: 1 }); }
  rbox(g, new THREE.Color(color).getHex(), 0, 1.45, -.35, 1.9, .42, .12, .2, { gloss: .6 });
  sign(g, [[`${emoji} ${label}`, 80]], 0, 1.45, -.285, 1.75, .36, { bg: color });
  for (const k of [0, 1]) for (const s of [-1, 1]) { const a = rbox(g, new THREE.Color(color).getHex(), s * .15, .08, .32 - k * .36, .42, .04, .1, .04); a.rotation.y = s * -.65; }
  return finish(g);
}
export function parkSpot() {
  const g = G(); pad(g, 0xe2e8f0, 1.5, 2.1);
  for (const s of [-1, 1]) rbox(g, P.white, s * .7, .07, 0, .07, .02, 2.0, .02);
  const s = sign(g, [['P', 120]], 0, .075, .55, .5, .5, { bg: '#4a7fe0', w: 200, h: 200, radius: 50 }); s.rotation.x = -Math.PI / 2;
  return finish(g);
}
export function returnBay() {
  const g = G(); pad(g, 0xffe2c4, 2.2, 2.2);
  for (let i = 0; i < 8; i++) rbox(g, i % 2 ? 0x3b3b4c : P.orange, -.98 + i * .28, .07, -1.0, .26, .02, .12, .02);
  const s = sign(g, [['TRẢ XE', 80]], 0, .075, .62, 1.2, .38, { bg: '#ff9a4a' }); s.rotation.x = -Math.PI / 2;
  const t = towTruck(); t.scale.setScalar(.72); t.position.set(0, .06, -.15); t.rotation.y = .3; g.add(t);
  return finish(g);
}
export function recycleBin() {
  const g = G(); rbox(g, P.green, 0, .42, 0, .72, .84, .6, .2, { gloss: .5 });
  rbox(g, 0x4fbf5c, 0, .88, 0, .78, .1, .66, .05, { gloss: .5 });
  sign(g, [['♻', 140]], 0, .45, .305, .4, .4, { bg: '#6fd67a', w: 200, h: 200, radius: 100 });
  return finish(g);
}

// ---------------- lighting / render helpers ----------------
export function setupRenderer(renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}
export function lights(scene, span = 3, target = new THREE.Vector3()) {
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xb7c7e6, 1.5));
  const key = new THREE.DirectionalLight(0xfff1dd, 2.4);
  key.position.set(target.x - span * .8, target.y + span * 2.2, target.z + span * 1.4);
  key.target.position.copy(target); scene.add(key.target);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -.0005;
  const c = key.shadow.camera; c.left = c.bottom = -span * 1.4; c.right = c.top = span * 1.4; c.near = .1; c.far = span * 8;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe3ff, 1.0); rim.position.set(target.x + span, target.y + span, target.z - span * 2); scene.add(rim);
}
export function shadowFloor(scene, size = 20, opacity = .16) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m); return m;
}


// ---------------- game-specific pieces ----------------
export function veggies() {
  const g = G();
  for (const [x, z, c, sc] of [[-.18, -.05, 0x5fbf4f, .16], [.1, .1, 0x7fd05a, .17], [.22, -.12, 0xff6b4f, .12], [-.04, -.16, 0xb4e06a, .13]]) ball(g, c, x, sc, z, sc, sc * 1.1, sc);
  const c = cone(g, P.orange, -.1, .2, .22, .05, .3); c.rotation.z = 1.2; ball(g, P.green, -.26, .24, .22, .05);
  return finish(g);
}
export function garage(label, color) {
  const g = G();
  rbox(g, 0xf7f1e8, 0, .75, -.25, 1.2, 1.5, .5, .16);
  rbox(g, 0x8a9bc0, 0, .55, -.02, .95, 1.0, .06, .05);
  for (let i = 0; i < 5; i++) rbox(g, 0xa9b7d6, 0, .15 + i * .2, .02, .93, .05, .03, .02);
  sign(g, [[label, 70]], 0, 1.28, .01, 1.0, .3, { bg: color });
  return finish(g);
}
export function crateStation(item) {
  const g = G(); rbox(g, P.wood, 0, .3, 0, .85, .6, .8, .12);
  rbox(g, 0xf3c48d, 0, .61, 0, .7, .04, .64, .03);
  const it = item(); it.scale.setScalar(.6); it.position.set(0, .62, 0); g.add(it);
  return finish(g);
}
export function poseChibi(g, mode, t, moving) {
  const { arms, body } = g.userData; if (!arms) return;
  const swing = moving ? Math.sin(t * 12) : 0;
  body.position.y = moving ? Math.abs(Math.sin(t * 12)) * .05 : Math.sin(t * 2.4) * .01;
  for (const a of arms) {
    if (mode === 'carryHigh') { a.sh.rotation.x = -2.9; a.sh.rotation.z = a.s * .25; }
    else if (mode === 'carry') { a.sh.rotation.x = -1.35; a.sh.rotation.z = a.s * .12; }
    else if (mode === 'scrub') { a.sh.rotation.x = -1.2 + (a.s > 0 ? Math.sin(t * 24) * .5 : 0); a.sh.rotation.z = a.s * .2; }
    else { a.sh.rotation.x = swing * a.s * .8; a.sh.rotation.z = a.s * .35; }
  }
}

// ---------------- "show, don't tell" stations ----------------
function stripes(g, w, z, y = .065) { const n = Math.round(w / .24); for (let i = 0; i < n; i++) rbox(g, i % 2 ? 0x3b3b4c : P.yellow, -w / 2 + .12 + i * .24, y, z, .22, .02, .12, .02); }
export function counterBlock(w = 1, d = 1, front = P.teal) {
  const g = G();
  rbox(g, front, 0, .36, 0, w, .72, d, .1, { gloss: .3 });
  rbox(g, 0xfff6ea, 0, .76, 0, w + .06, .1, d + .06, .05, { rough: .5 });
  return finish(g);
}
/** Vehicle dispenser: counter with a spinning mini model of the vehicle on a turntable. */
export function showroom(model, scale, color) {
  const g = counterBlock(.95, 1.25, color);
  const spin = G(); spin.position.y = .82; g.add(spin);
  cyl(spin, 0xdfe6ee, 0, 0, 0, .52, .52, .05, { gloss: .8, rough: .2 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ball(spin, P.yellow, Math.cos(a) * .47, .04, Math.sin(a) * .47, .03, .03, .03, { emissive: 0x665500 }); }
  const m = model(); m.scale.setScalar(scale); m.position.y = .03; spin.add(m);
  g.userData.spin = spin;
  return finish(g);
}
/** Car wash: basin + gantry arch with nozzles + spinning brushes + bucket. */
export function carWash(o = {}) {
  const { iconRot = 0 } = o;
  const g = G();
  rbox(g, 0x7cc9ff, 0, .1, 0, 2.05, .2, 2.05, .25, { gloss: .5 });
  rbox(g, 0xb8ecff, 0, .19, 0, 1.8, .04, 1.8, .2, { gloss: 1, rough: .05 });
  const sp = decal(drawSponge, 1.4, iconRot); sp.position.set(0, .215, .12); g.add(sp);
  for (let i = -3; i <= 3; i++) rbox(g, 0x5aa8e0, i * .22, .215, .82, .1, .01, .12, .01);
  const arch = G(); arch.position.z = -.88; g.add(arch);
  for (const s of [-1, 1]) rbox(arch, 0x4a90e2, s * 1.0, 1.0, 0, .2, 2.0, .26, .08, { gloss: .5 });
  rbox(arch, 0x4a90e2, 0, 2.02, 0, 2.25, .26, .3, .1, { gloss: .5 });
  for (const x of [-.6, -.2, .2, .6]) { cyl(arch, 0xdfe6ee, x, 1.84, .1, .05, .07, .12); ball(arch, 0xa8e4ff, x, 1.68, .14, .05, .08, .05, { opacity: .8, gloss: 1 }); }
  const brushes = [];
  for (const s of [-1, 1]) {
    const b = G(); b.position.set(s * .78, .25, -.55); g.add(b);
    cyl(b, 0xdfe6ee, 0, .75, 0, .04, .04, 1.5);
    for (let k = 0; k < 6; k++) torus(b, s > 0 ? P.pink : P.blue, 0, .2 + k * .22, 0, .16, .09, { rough: .95 }).rotation.x = Math.PI / 2;
    brushes.push(b);
  }
  g.userData.brushes = brushes;
  cyl(g, 0xff9a4a, .85, .38, .82, .17, .14, .32, { gloss: .5 });
  rbox(g, P.yellow, .85, .58, .82, .22, .12, .16, .05);
  for (const [x, z, s] of [[-.75, .7, .12], [.55, .55, .09], [-.4, .82, .08]]) ball(g, P.white, x, .26, z, s, s, s, { opacity: .9, gloss: 1 });
  return finish(g);
}
/** Painted floor icon (canvas, 32×32 design units) lying flat; `rot` turns it in-plane so it reads upright on screen. */
export function decal(draw, size, rot = 0, opacity = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'); x.scale(8, 8); draw(x);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false }));
  m.rotation.set(-Math.PI / 2, 0, rot); m.renderOrder = 1;
  return m;
}
const WRENCH_PATH = 'M7 25l11-11a6 6 0 0 1 7.5-7.5l-4 4 1 3 3 1 4-4A6 6 0 0 1 22 18L11 29z';
export function drawWrench(x) {
  const p = new Path2D(WRENCH_PATH);
  x.lineJoin = 'round'; x.lineWidth = 2.4; x.strokeStyle = '#ffffff'; x.stroke(p);
  x.fillStyle = '#56607a'; x.fill(p);
}
export function drawSponge(x) {
  const rr = (X, Y, W, H, R) => { x.beginPath(); x.roundRect(X, Y, W, H, R); };
  x.lineWidth = 1.6; x.strokeStyle = '#ffffff';
  rr(4.5, 13, 23, 11, 3); x.fillStyle = '#ffd54d'; x.fill(); x.stroke();          // sponge
  rr(4.5, 9.5, 23, 5, [3, 3, 1, 1]); x.fillStyle = '#4fc46a'; x.fill(); x.stroke(); // green scrub side
  x.fillStyle = '#e3aa2c';
  for (const [cx, cy, r] of [[9, 17.5, 1.3], [15, 20.5, 1.1], [21, 17, 1.4], [24.5, 21, .9], [11.5, 21.5, .8]]) { x.beginPath(); x.ellipse(cx, cy, r, r * .8, 0, 0, 7); x.fill(); }
  for (const [cx, cy, r] of [[7.5, 5.5, 2.4], [13, 3.6, 1.5], [26, 5, 2], [21.5, 2.6, 1.2]]) {               // bubbles
    x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = 'rgba(255,255,255,.95)'; x.fill(); x.strokeStyle = '#7cc9ff'; x.lineWidth = .9; x.stroke();
  }
}
/** Repair bay: same footprint as the car wash — lift posts, big raising platform with a painted wrench, tool chest, tyre stack. */
export function repairBay(o = {}) {
  const { iconRot = 0 } = o;
  const g = G();
  rbox(g, 0xfff0c2, 0, .03, 0, 2.05, .06, 2.05, .06, { rough: .9 });
  stripes(g, 2.0, .96);
  for (const s of [-1, 1]) { rbox(g, P.yellow, s * .98, .78, -.3, .18, 1.56, .22, .05, { gloss: .5 }); rbox(g, 0x3b3b4c, s * .98, 1.58, -.3, .22, .06, .26, .02); }
  const plat = G(); g.add(plat);
  rbox(plat, P.yellow, 0, .17, 0, 1.8, .06, 1.4, .05, { gloss: .4 });         // yellow rim
  rbox(plat, 0xc9d3de, 0, .21, 0, 1.66, .06, 1.26, .04, { gloss: .3 });      // steel deck
  for (const s of [-1, 1]) rbox(plat, 0x8a96a8, s * .9, .19, -.3, .14, .05, .16, .02);
  const w = decal(drawWrench, 1.05, iconRot); w.position.set(0, .245, 0); plat.add(w);
  g.userData.platform = plat;
  const chest = G(); chest.position.set(.8, 0, -.85); g.add(chest);
  rbox(chest, P.red, 0, .38, 0, .42, .7, .34, .06, { gloss: .6 });
  for (let i = 0; i < 4; i++) { rbox(chest, 0xd8434f, 0, .14 + i * .16, .175, .36, .12, .02, .02); rbox(chest, P.steel, 0, .14 + i * .16, .19, .16, .025, .02, .01); }
  const wr = wrench(); wr.scale.setScalar(.45); wr.position.set(0, .75, 0); chest.add(wr);
  for (let i = 0; i < 2; i++) { const t = torus(g, P.tire, -.82, .1 + i * .17, -.82, .17, .08, { rough: .85 }); t.rotation.x = Math.PI / 2; }
  return finish(g);
}
/** Return bay: flatbed tow truck parked over hazard stripes; drives away when fed a vehicle. */
export function towBay() {
  const g = G();
  rbox(g, 0xffe2c4, 0, .03, 0, 1.5, .06, 1.6, .05, { rough: .9 });
  stripes(g, 1.45, .74); stripes(g, 1.45, -.74);
  const truck = G(); g.add(truck);
  const t = towTruck(); t.rotation.y = Math.PI / 2; t.scale.setScalar(.72); truck.add(t);
  g.userData.truck = truck;
  return finish(g);
}
/** Item crate: wooden crate, big item on the lid, picture sticker on the front. */
export function itemCrate(model, tex, tint, itemScale = .82) {
  const g = G();
  rbox(g, 0xd99a5b, 0, .32, 0, .86, .64, .8, .08);
  for (const y of [.14, .32, .5]) rbox(g, 0xc4834a, 0, y, .405, .8, .03, .01, .01);
  rbox(g, tint, 0, .66, 0, .9, .08, .84, .04, { gloss: .4 });
  const st = put(g, new THREE.Mesh(new THREE.CircleGeometry(.24, 32), new THREE.MeshBasicMaterial({ color: 0xffffff })), 0, .34, .412);
  if (tex) { const ic = put(g, new THREE.Mesh(new THREE.PlaneGeometry(.42, .42), new THREE.MeshBasicMaterial({ map: tex, transparent: true })), 0, .34, .416); ic.renderOrder = 2; }
  const m = model(); m.scale.setScalar(itemScale); m.position.y = .7; g.add(m);
  return finish(g);
}

/** Vehicle bay: pad + roll-up door on the back (-x) wall + coloured sign with the vehicle picture. */
export function garageBay(color, tex) {
  const g = G();
  rbox(g, 0xe2e8f0, 0, .03, 0, 1.3, .06, 1.22, .04, { rough: .9 });
  for (const s2 of [-1, 1]) rbox(g, P.yellow, .05, .07, s2 * .6, 1.15, .06, .06, .03);
  rbox(g, 0xf7f1e8, -.74, .72, 0, .2, 1.44, 1.28, .06);
  rbox(g, 0x8a9bc0, -.63, .5, 0, .04, .88, .98, .03);
  for (let i = 0; i < 5; i++) rbox(g, 0xa9b7d6, -.605, .12 + i * .18, 0, .03, .04, .96, .01);
  rbox(g, color, -.62, 1.17, 0, .08, .36, 1.18, .08, { gloss: .4 });
  if (tex) {
    const disc = put(g, new THREE.Mesh(new THREE.CircleGeometry(.2, 32), new THREE.MeshBasicMaterial({ color: 0xffffff })), -.575, 1.17, 0); disc.rotation.y = Math.PI / 2;
    const ic = put(g, new THREE.Mesh(new THREE.PlaneGeometry(.36, .36), new THREE.MeshBasicMaterial({ map: tex, transparent: true })), -.57, 1.17, 0); ic.rotation.y = Math.PI / 2;
  }
  ball(g, P.yellow, -.6, 1.42, .45, .05, .05, .05, { emissive: 0x665500 });
  ball(g, P.yellow, -.6, 1.42, -.45, .05, .05, .05, { emissive: 0x665500 });
  return finish(g);
}

/** Visible damage for a broken vehicle: dents, hanging bumper, smashed headlight (cars) / bent bars (bike). */
export function damage(kind) {
  const g = G();
  const dent = 0x1d3a4f, scar = 0x2a3348;
  if (kind === 'bike') {
    const bar = cap(g, P.steel, .05, .9, .3, .03, .5); bar.rotation.set(0, .5, Math.PI / 2 - .5);
    ball(g, dent, .17, .45, -.05, .1, .07, .14); ball(g, dent, -.18, .4, -.2, .08, .06, .1);
    ball(g, scar, 0, .72, .385, .07, .07, .03);
    const m = rbox(g, P.white, .22, .2, .48, .3, .06, .05, .02); m.rotation.z = -.6;
    dizzy(g, 1.25);
    return finish(g);
  }
  const L = kind === 'vf9' ? 1.9 : 1.45, W = kind === 'vf9' ? 1.18 : 1.05, base = kind === 'vf9' ? .32 : .28;
  const H = kind === 'vf9' ? .5 : .42;
  // popped-open bonnet (hinged at its rear edge)
  rbox(g, 0x2a3348, 0, base + H - .01, L / 2 - L * .17, W * .78, .06, L * .27, .04);
  rbox(g, 0x5b6478, -.12, base + H + .05, L / 2 - L * .17, .22, .1, .16, .03);
  cyl(g, P.orange, .16, base + H + .06, L / 2 - L * .2, .06, .06, .1);
  const hinge = G(); hinge.position.set(0, base + H + .02, L / 2 - L * .31); hinge.rotation.x = -1.15; g.add(hinge);
  rbox(hinge, 0x5fe0cf, 0, 0, L * .14, W * .82, .05, L * .28, .04, { gloss: .8, rough: .35 });
  for (let i = 0; i < 3; i++) torus(g, P.steel, -.12 + i * .12, base + H + .08, L / 2 - .2, .05, .015).rotation.y = Math.PI / 2;
  const bump = rbox(g, P.white, -W * .14, base - .02, L / 2 + .08, W * .66, .1, .07, .03); bump.rotation.z = .42;
  ball(g, scar, W * .3, base + .25, L / 2 + .005, .11, .11, .04);
  for (const [x, y, z, s] of [[W / 2 + .01, base + .25, .2, .16], [-W / 2 - .01, base + .22, -.3, .13], [.1, base + .44, L / 2 - .2, .14]]) ball(g, dent, x, y, z, Math.abs(x) > .3 ? .04 : s, s * .55, Math.abs(x) > .3 ? s : .05);
  for (const z of [-.1, .05]) { const sc2 = rbox(g, scar, W / 2 + .015, base + .3 + z, z * 2, .01, .02, .35, .005); sc2.rotation.x = .3; }
  dizzy(g, base + H + .75);
  return finish(g);
}
/** Cartoon "dizzy stars" orbiting above a broken vehicle (animated via userData.stars). */
function dizzy(g, y) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? .05 : .12, a = i / 10 * Math.PI * 2 - Math.PI / 2; i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: .04, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 });
  const stars = G(); stars.position.y = y + .3; stars.scale.setScalar(1.6); g.add(stars);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const m = put(stars, new THREE.Mesh(geo, mat(P.yellow, { emissive: 0x7a5a00, gloss: .6 })), Math.cos(a) * .38, 0, Math.sin(a) * .38); m.rotation.x = -.6; }
  g.userData.stars = stars;
}

/** Hộp đựng đồ: teal delivery box with a lid and a lightning badge. */
export function deliveryBox() {
  const g = G();
  // white parcel box: off-white body, light-grey lid so its edges still read on the pale floor
  rbox(g, 0xf7f8fb, 0, .24, 0, .6, .44, .5, .08, { gloss: .6, rough: .35 });
  rbox(g, 0xd5dce5, 0, .48, 0, .64, .07, .54, .04, { gloss: .5 });
  rbox(g, 0xffffff, 0, .53, 0, .2, .04, .08, .03);
  const badge = cone(g, P.yellow, 0, .26, .256, .09, .02, { emissive: 0x554400 }, 3); badge.rotation.x = Math.PI / 2;
  ball(g, P.yellow, 0, .26, .255, .085, .085, .01, { emissive: 0x554400 });
  for (const s of [-1, 1]) rbox(g, 0xb9c3cf, s * .31, .26, 0, .02, .1, .2, .01);
  return finish(g);
}

/** Bottom-row vehicle bay: pad, side curbs, painted vehicle icon on the floor and a low sign tilted to the camera. */
export function bayPad(color, tex) {
  const g = G();
  rbox(g, 0xe2e8f0, 0, .03, 0, 1.3, .06, 1.7, .04, { rough: .9 });
  for (const s2 of [-1, 1]) rbox(g, P.yellow, s2 * .62, .07, 0, .06, .06, 1.6, .03);
  rbox(g, color, 0, .065, .78, 1.2, .02, .12, .02);
  if (tex) {
    const d = put(g, new THREE.Mesh(new THREE.CircleGeometry(.42, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .35 })), 0, .066, 0); d.rotation.x = -Math.PI / 2;
    const plate = G(); plate.position.set(0, .2, .95); plate.rotation.x = -.9; g.add(plate);
    rbox(plate, color, 0, 0, 0, .62, .34, .05, .06, { gloss: .4 });
    put(plate, new THREE.Mesh(new THREE.CircleGeometry(.15, 32), new THREE.MeshBasicMaterial({ color: 0xffffff })), 0, 0, .027);
    put(plate, new THREE.Mesh(new THREE.PlaneGeometry(.28, .28), new THREE.MeshBasicMaterial({ map: tex, transparent: true })), 0, 0, .03);
  }
  return finish(g);
}
/** Empty tow pad framed with black/yellow hazard stripes. */
export function towPad() {
  const g = G();
  rbox(g, 0xd9dde6, 0, .03, 0, 1.6, .06, 1.7, .04, { rough: .9 });
  const n = 7;
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? 0x2a2a36 : P.yellow;
    rbox(g, c, -.69 + i * .23, .07, .8, .22, .02, .1, .01); rbox(g, c, -.69 + i * .23, .07, -.8, .22, .02, .1, .01);
    rbox(g, c, .75, .07, -.69 + i * .23, .1, .02, .22, .01); rbox(g, c, -.75, .07, -.69 + i * .23, .1, .02, .22, .01);
  }
  return finish(g);
}

/** Fire extinguisher (held tool). */
export function extinguisher() {
  const g = G();
  cap(g, P.red, 0, .32, 0, .13, .32, { gloss: .8, rough: .3 });
  rbox(g, P.white, 0, .3, .12, .16, .14, .02, .02);
  cyl(g, 0x2a2a36, 0, .66, 0, .07, .09, .1);
  rbox(g, 0x2a2a36, .06, .73, 0, .2, .04, .06, .02);
  const hose = torus(g, 0x2a2a36, -.1, .55, .05, .12, .02, {}, Math.PI); hose.rotation.y = Math.PI / 2;
  cyl(g, 0x2a2a36, -.1, .44, .17, .03, .05, .12).rotation.x = Math.PI / 2;
  return finish(g);
}
/** Red wall rack holding the extinguisher. */
export function extinguisherRack() {
  const g = G();
  rbox(g, 0xffe1e1, 0, .03, 0, .7, .06, .6, .04, { rough: .9 });
  rbox(g, P.red, 0, .75, -.22, .62, 1.5, .1, .08, { gloss: .5 });
  rbox(g, P.white, 0, 1.3, -.165, .44, .26, .02, .05);
  sign(g, [['🧯', 120]], 0, 1.3, -.15, .3, .24, { bg: '#ffffff', w: 220, h: 180, radius: 40 });
  const e = extinguisher(); e.position.set(0, .1, 0); g.add(e);
  g.userData.ext = e;
  return finish(g);
}
/** Animated flames for a burning vehicle (flicker via userData.flames children). */
export function flames(y) {
  const g = G();
  const cols = [0xff5a1f, 0xff9a2e, 0xffd54d];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, r = i % 2 ? .28 : .12;
    const c = cone(g, cols[i % 3], Math.cos(a) * r, y + .2, Math.sin(a) * r, .14 + (i % 3) * .03, .55 - (i % 3) * .1, { emissive: cols[i % 3], opacity: .92 }, 10);
    c.userData.base = c.position.y;
  }
  return g;
}
const charredMat = new THREE.MeshStandardMaterial({ color: 0x2b2b31, roughness: .95 });
const charredGlass = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: .6 });
/** Turn a vehicle model into a burnt-out wreck (swaps materials on its meshes). */
export function charr(root) {
  root.traverse(o => { if (o.isMesh) o.material = o.material?.color?.getHex?.() === P.glass ? charredGlass : charredMat; });
  for (const [x, z] of [[.15, .1], [-.2, -.3]]) { const s = ball(root, 0x777a84, x, 1.0, z, .14, .14, .14, { opacity: .6, rough: 1 }); s.userData.wisp = true; }
}

// ---------------- level 2–5 items & cargo ----------------
/** Thùng giữ lạnh: blue cooler, white lid, snowflake badge. */
export function coldBox() {
  const g = G();
  rbox(g, 0x3d8ef0, 0, .22, 0, .62, .4, .46, .1, { gloss: .6, rough: .3 });
  rbox(g, P.white, 0, .45, 0, .66, .09, .5, .05, { gloss: .5 });
  rbox(g, 0x2a5fb0, 0, .52, 0, .3, .05, .08, .03);
  for (let i = 0; i < 3; i++) { const b = rbox(g, P.white, 0, .23, .235, .05, .22, .01, .01); b.rotation.z = i * Math.PI / 3; }
  return finish(g);
}
/** Ghế trẻ em: pink child seat with a high back and straps. */
export function childSeat() {
  const g = G();
  rbox(g, 0xff8fb1, 0, .1, 0, .5, .16, .5, .07, { gloss: .4 });
  rbox(g, 0xff8fb1, 0, .38, -.2, .5, .56, .12, .08, { gloss: .4 });
  for (const s of [-1, 1]) rbox(g, 0xff6f9c, s * .24, .25, -.02, .06, .26, .44, .03);
  rbox(g, 0xffd1df, 0, .19, .02, .36, .04, .36, .03);
  for (const s of [-1, 1]) rbox(g, 0x34406a, s * .09, .38, -.13, .05, .4, .02, .01);
  ball(g, P.yellow, 0, .3, -.125, .04, .04, .02);
  return finish(g);
}
/** Áo mưa: folded yellow raincoat with a hood. */
export function raincoat() {
  const g = G();
  rbox(g, 0xffd54d, 0, .1, 0, .56, .16, .44, .08, { gloss: .7, rough: .25 });
  rbox(g, 0xffc61a, 0, .2, .02, .5, .06, .38, .05, { gloss: .7, rough: .25 });
  dome(g, 0xffc61a, 0, .2, -.12, .16, .14, .14, 1.5, { gloss: .7, rough: .25 });
  for (const x of [-.12, 0, .12]) ball(g, P.white, x, .24, .2, .025, .025, .015);
  return finish(g);
}
/** Cành đào: brown branch with pink blossoms in a red-ribboned bundle. */
export function peachBranch() {
  const g = G();
  const stem = cap(g, 0x7a4a2a, 0, .4, 0, .04, .7); stem.rotation.z = .15;
  for (const [x, y, r] of [[-.12, .55, .5], [.14, .7, -.6], [-.06, .85, .3]]) { const b = cap(g, 0x7a4a2a, x, y, 0, .025, .25); b.rotation.z = r; }
  for (const [x, y, z] of [[-.2, .62, .05], [.22, .78, -.04], [-.1, .95, .06], [.05, 1.0, -.05], [.16, .58, .07], [-.24, .8, -.05], [.0, .78, .1], [.1, .9, .08]]) {
    ball(g, 0xff9ec4, x, y, z, .07); ball(g, 0xffd1e2, x + .02, y + .02, z + .03, .03);
  }
  torus(g, P.red, 0, .2, 0, .07, .025).rotation.x = Math.PI / 2;
  return finish(g);
}
/** Cây quất: terracotta pot, round green crown, orange fruits, red envelope tag. */
export function kumquatTree() {
  const g = G();
  cyl(g, 0xd9733f, 0, .14, 0, .2, .15, .28, { rough: .8 });
  rbox(g, 0xc4612f, 0, .29, 0, .44, .04, .44, .03);
  cap(g, 0x7a4a2a, 0, .4, 0, .035, .15);
  ball(g, 0x3f9e4d, 0, .68, 0, .3, .28, .3, { rough: .8 });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, y = .55 + (i % 3) * .1; ball(g, 0xff9a1f, Math.cos(a) * .26, y, Math.sin(a) * .26, .05, .05, .05, { gloss: .8 }); }
  rbox(g, P.red, .16, .78, .22, .1, .14, .01, .01);
  return finish(g);
}
/** Cargo: fresh goods (a fish on ice). */
export function fish() {
  const g = G();
  rbox(g, 0xd6f1ff, 0, .06, 0, .5, .1, .32, .05, { opacity: .9 });
  ball(g, 0x7fb3d9, 0, .18, 0, .2, .08, .07, { gloss: .8 });
  const tail = cone(g, 0x5f93c0, -.24, .18, 0, .07, .12, {}, 3); tail.rotation.z = Math.PI / 2;
  ball(g, P.eye, .13, .2, .05, .015);
  return finish(g);
}
/** Cargo: parent with a baby on the hip. */
export function family() {
  const g = chibi({ shirt: 0x6fc3e0, pants: 0x4a5068, hair: P.hairBrown, style: 'bun', pose: 'carry' });
  const baby = G(); baby.position.set(0, .62, .3); g.add(baby);
  ball(baby, 0xfff0f5, 0, 0, 0, .14, .14, .12);
  ball(baby, P.skin, 0, .18, .02, .12);
  for (const s of [-1, 1]) ball(baby, P.eye, s * .04, .19, .12, .015, .02, .01);
  return finish(g);
}
/** Tết decor: hanging red lantern. */
export function lantern() {
  const g = G();
  ball(g, 0xe8342e, 0, 0, 0, .2, .24, .2, { emissive: 0x5a0a08, gloss: .5 });
  cyl(g, P.gold, 0, .25, 0, .08, .08, .05); cyl(g, P.gold, 0, -.25, 0, .08, .08, .05);
  for (let i = 0; i < 5; i++) cap(g, P.gold, (i - 2) * .025, -.38, 0, .008, .14);
  return finish(g);
}
/** Tết decor: small blossoming peach tree. */
export function peachTree() {
  const g = G();
  cyl(g, 0xd9733f, 0, .15, 0, .25, .2, .3);
  const t = cap(g, 0x7a4a2a, 0, .6, 0, .06, .6); t.rotation.z = .1;
  for (let i = 0; i < 14; i++) { const a = i * 2.39, r = .25 + (i % 3) * .1; ball(g, i % 2 ? 0xff9ec4 : 0xffc2d9, Math.cos(a) * r, 1.0 + (i % 4) * .1, Math.sin(a) * r, .12); }
  return finish(g);
}
