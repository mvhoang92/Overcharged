import * as THREE from 'three';

const navy = 0x20354a, mint = 0xc9f5dd;
const materials = new Map<number, THREE.MeshStandardMaterial>();
function material(color: number) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .83 }));
  return materials.get(color)!;
}

function joint(parent: THREE.Group, name: string, x: number, y: number, z: number) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function form(parent: THREE.Group, color: number, x: number, y: number, z: number,
  width: number, height: number, depth: number, square = false) {
  const mesh = new THREE.Mesh(square ? new THREE.BoxGeometry() : new THREE.SphereGeometry(.5, 12, 9), material(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  parent.add(mesh);
  return mesh;
}

// Shirt, skin and hair colours stay with the character in every pose.
const colours = {
  ti: [0x2376d2, 0xeab087, 0x282733],
  na: [0xc82f3e, 0xf4bd95, 0x573425],
  hung: [0x8653c6, 0xcd8b62, 0x272a38],
  thao: [0xe8a628, 0xe8a97f, 0x352641],
  driver: [0x32c3b2, 0xd7956b, 0x252c38],
  customer: [0xb9d3dd, 0xeab087, 0x282733],
  schoolgirl: [0xf7f5ec, 0xf2b396, 0x332635],
  schoolboy: [0xf2f4eb, 0xda9468, 0x282c37],
  streetKid: [0x514167, 0xd59773, 0x28232e],
  marketGuest: [0x905da3, 0xdf9f73, 0x432e31],
  tourist: [0xd36950, 0xf3bb90, 0x543626],
} as const;
type CharacterStyle = keyof typeof colours;

function dress(style: CharacterStyle, body: THREE.Group, head: THREE.Group, hand: THREE.Group) {
  const [shirt,,hair] = colours[style];
  switch (style) {
    case 'na':
    case 'schoolgirl':
      form(head, hair, -.13, .04, -.19, .20, .36, .20).rotation.z = -.38;
      form(head, style === 'na' ? 0xff7658 : 0xf3c34d, -.12, .13, -.17, .14, .09, .12);
      if (style === 'na') form(body, 0xf35d4d, 0, .22, .16, .33, .40, .043, true);
      else {
        form(body, 0x435984, 0, .02, 0, .48, .22, .34);
        form(body, 0xa73d53, .07, .42, .16, .14, .06, .035, true);
        form(hand, 0xab586b, .02, -.13, 0, .07, .26, .18, true);
      }
      break;
    case 'hung':
    case 'driver':
      form(head, shirt, 0, .17, -.007, .50, .30, .44);
      form(head, style === 'hung' ? 0xb688e1 : 0x10685c, 0, .11, .05, .52, .048, .47);
      form(head, mint, 0, .24, -.006, .052, .17, .40);
      for (const side of [-1, 1]) form(body, style === 'hung' ? 0xc69de9 : mint, side * .13, .34, .13, .054, .28, .05, true);
      break;
    case 'thao':
      for (const side of [-1, 1]) {
        form(head, hair, side * .19, .01, -.04, .11, .37, .22);
        const frame = new THREE.Mesh(new THREE.TorusGeometry(.056, .012, 6, 16), materials.get(navy));
        frame.position.set(side * .085, .018, .204);
        frame.scale.x = 1.24;
        head.add(frame);
      }
      form(head, navy, 0, .025, .205, .057, .015, .014, true);
      form(body, 0x885635, -.18, .13, .11, .17, .22, .049, true);
      form(body, 0xffefcb, -.18, .14, .14, .137, .17, .015, true);
      break;
    case 'schoolboy':
      form(body, 0x467ab8, 0, .27, -.17, .36, .42, .20, true);
      for (const side of [-1, 1]) form(body, 0xc95249, side * .045, .43, .147, .047, .17, .032, true).rotation.z = side * .36;
      break;
    case 'streetKid':
    case 'tourist':
      form(head, style === 'tourist' ? 0xf1c777 : shirt, 0, .19, -.018, .46, .24, .40);
      form(head, style === 'tourist' ? 0xe7ac5c : 0xc57650, 0, .135, style === 'tourist' ? .17 : -.17, .34, .046, .22);
      if (style === 'tourist') {
        form(hand, navy, .03, -.12, .02, .044, .2, .041, true);
        form(hand, 0xf2b970, .03, -.30, .02, .18, .30, .26, true);
      } else {
        form(hand, 0x847156, 0, .12, .07, .04, .56, .04);
        form(hand, 0x98a9bb, 0, .43, .07, .072, .15, .045);
      }
      break;
    case 'marketGuest': {
      const hat = new THREE.Mesh(new THREE.ConeGeometry(.34, .23, 16), material(0xdab377));
      hat.position.y = .245;
      head.add(hat);
      form(hand, 0xcfab72, .035, -.16, 0, .20, .24, .24);
      break;
    }
  }
}

export function createCharacter(style: CharacterStyle = 'ti') {
  const root = new THREE.Group();
  const office = style === 'customer';
  const [shirt, skin, hair] = colours[style];
  const gloves = ['ti', 'na', 'hung', 'thao', 'driver'].includes(style);
  const pants = office ? 0x414655 : navy;
  const body = joint(root, 'body', 0, .63, 0);
  form(body, pants, 0, .035, 0, .42, .21, .30);
  form(body, shirt, 0, .30, 0, .56, .56, .38);
  form(body, navy, 0, .11, .008, .426, .075, .294, true);
  form(body, office ? 0xa55e50 : mint, -.11, .41, .147, .135, .053, .022, true);
  form(body, skin, 0, .60, 0, .16, .17, .16);
  const head = joint(body, 'head', 0, .78, 0);
  head.position.y = .86;
  head.scale.set(1.67, 1.46, 1.58);
  const eyes = [];
  form(head, skin, 0, 0, .01, .43, .49, .39);
  form(head, hair, 0, .142, -.02, .452, .26, .399);
  form(head, hair, -.085, .138, .138, .25, .13, .12).rotation.z = -.33;
  for (const side of [-1, 1]) {
    form(head, skin, side * .21, -.007, 0, .07, .112, .08);
    const eye = joint(head, 'eye', side * .087, .014, .19);
    form(eye, navy, 0, 0, 0, .052, .075, .030);
    form(eye, 0xfff8e5, -.009, .017, .014, .017, .019, .009);
    eyes.push(eye);
    form(head, 0xe89682, side * .143, -.035, .156, .072, .03, .019);
    form(head, hair, side * .089, .07, .185, .065, .018, .015);
  }
  form(head, skin, 0, -.035, .20, .066, .072, .055);
  if (style === 'ti') {
    form(head, 0xf3bd49, 0, .128, .023, .46, .071, .40);
    for (const x of [-.09, .035]) form(head, hair, x, .25, -.06, .15, .22, .18).rotation.z = -.45;
    form(body, 0xcf9245, .18, .07, .10, .15, .17, .14, true);
  } else if (office) {
    form(body, 0x813f50, 0, .35, .17, .059, .27, .022, true);
  }
  const limbs = [-1, 1].map(side => {
    const hip = joint(body, `hip-${side}`, side * .124, 0, 0);
    hip.scale.set(1.18, .76, 1.15);
    hip.rotation.order = 'YXZ';
    form(hip, pants, 0, -.122, 0, .174, .31, .19);
    const knee = joint(hip, `knee-${side}`, 0, -.256, 0);
    form(knee, pants, 0, -.131, 0, .143, .29, .155);
    const ankle = joint(knee, `ankle-${side}`, 0, -.264, 0);
    form(ankle, office ? navy : 0x355777, 0, -.025, .051, .17, .156, .263);
    form(ankle, office ? 0x343437 : mint, 0, -.087, .051, .168, .042, .239, true);
    const shoulder = joint(body, `shoulder-${side}`, side * .234, .473, 0);
    form(shoulder, shirt, 0, -.115, 0, .166, .284, .175);
    const elbow = joint(shoulder, `elbow-${side}`, 0, -.219, 0);
    form(elbow, skin, 0, -.10, 0, .117, .238, .13);
    const wrist = joint(elbow, `wrist-${side}`, 0, -.213, .006);
    form(wrist, gloves ? navy : skin, 0, -.021, .02, .168, .162, .156);
    if (office && side === 1) {
      form(wrist, 0x79503c, .044, -.19, 0, .115, .29, .34, true);
      form(wrist, 0xc29861, .044, -.061, 0, .082, .065, .11, true);
    }
    return { hip, knee, ankle, shoulder, elbow, wrist, side };
  });
  dress(style, body, head, limbs[1].wrist);
  // Separate front (cargo) and back (passenger) sockets; 'load' mirrors the active one for callers.
  const loadFront = joint(body, 'load-front', 0, .04, .36);
  const loadBack = joint(body, 'load-back', 0, -.16, -.43);
  const socket = joint(body, 'load', 0, .04, .36);
  root.userData.rig = { body, head, limbs, socket, loadFront, loadBack, eyes };
  return root;
}

const legMatrix = new THREE.Matrix4();
const solePoint = new THREE.Vector3();

interface Motion {
  mode?: string; heavy?: boolean; time?: number; phase?: number; stride?: number;
  dash?: number; scrub?: number; crouch?: number; seated?: number | boolean;
}

export function poseCharacter(root: THREE.Group, {
  mode = 'empty', heavy = false, time = 0, phase = 0, stride = 0,
  dash = 0, scrub = 0, crouch = 0, seated = false,
}: Motion = {}) {
  const rig = root.userData.rig;
  if (!rig) return;
  const { body, head, socket, loadFront, loadBack, limbs } = rig;
  const wave = Math.sin(phase) * stride;
  const seat = Number(seated);
  const bend = crouch * .78 + (heavy ? .26 : 0);
  body.position.y = .485 + .016 * Math.sin(time * 3) + .062 * wave * wave - .07 * bend;
  body.rotation.z = wave * (heavy ? .04 : .085);
  body.rotation.x = .11 * stride + .39 * dash + .25 * crouch + .19 * scrub
    + (mode === 'passenger' ? .14 : heavy ? -.04 : 0);
  head.rotation.x = -body.rotation.x * .70 + .052 * Math.sin(phase * 2 - .4) * stride;
  head.rotation.z = -body.rotation.z * .60;
  const blink = Math.min(1, .12 + Math.abs(time % 3.65 - 3.42) * 13);
  for (const eye of rig.eyes) eye.scale.y = blink;
  loadFront.position.set(0, heavy ? -.03 : .04, heavy ? .38 : .36);
  loadBack.position.set(0, -.16, -.43);
  socket.position.copy(mode === 'passenger' ? loadBack.position : loadFront.position);
  for (const { hip, knee, ankle, shoulder, elbow, side } of limbs) {
    const step = side * wave;
    hip.rotation.y = side * seat * .76;
    hip.rotation.x = THREE.MathUtils.lerp(-step * (heavy ? .40 : .67) - bend, -1.32, seat);
    knee.rotation.x = THREE.MathUtils.lerp(Math.max(0, -step) * .78 + bend * 1.65, 1.34 + step * .22, seat);
    ankle.rotation.x = THREE.MathUtils.lerp(
      -(body.rotation.x + hip.rotation.x + knee.rotation.x) * .85,
      -.60 * (hip.rotation.x + knee.rotation.x),
      seat,
    );
    shoulder.rotation.z = side * THREE.MathUtils.lerp(mode === 'cargo' || mode === 'passenger' ? .04 : .125, .04, seat);
    const shoulderAngle = mode === 'cargo'
      ? (heavy ? -.26 : -.22) + crouch * .12
      : mode === 'passenger' ? .72
      : scrub ? -1.29 + (side === 1 ? .58 * scrub : 0) : step * .73 - dash * .19;
    const elbowAngle = mode === 'cargo'
      ? (heavy ? -.92 : -1.04) + crouch * .24
      : mode === 'passenger' ? .36
      : scrub ? -.42 - (side === 1 ? scrub * .60 : 0) : -.29 - Math.max(0, -step) * .57;
    shoulder.rotation.x = THREE.MathUtils.lerp(shoulderAngle, -.83, seat);
    elbow.rotation.x = THREE.MathUtils.lerp(elbowAngle, -.40, seat);
  }
  // Keep standing/running/crouching feet on or above the floor despite hip non-uniform scale.
  if (seat < 1) {
    body.updateMatrix();
    let minSoleY = Infinity;
    for (const { hip, knee, ankle } of limbs) {
      hip.updateMatrix();
      knee.updateMatrix();
      ankle.updateMatrix();
      legMatrix.copy(body.matrix).multiply(hip.matrix).multiply(knee.matrix).multiply(ankle.matrix);
      for (const x of [-.084, .084]) {
        for (const z of [-.0685, .1705]) {
          solePoint.set(x, -.108, z).applyMatrix4(legMatrix);
          if (solePoint.y < minSoleY) minSoleY = solePoint.y;
        }
      }
    }
    if (minSoleY < 0) body.position.y -= minSoleY * (1 - seat);
  }
}
