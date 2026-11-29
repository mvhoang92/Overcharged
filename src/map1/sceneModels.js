import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCharacter, poseCharacter } from './characterMotion.ts';

const palette = {
  ink: 0x213538, teal: 0x32c3b2, deepTeal: 0x237d76, lime: 0xa8e26e,
  cream: 0xf7efcd, glass: 0x304e65, gold: 0xffc54e, steel: 0x8ca3a0,
};
const materials = new Map();

function mesh(parent, geometry, color, x = 0, y = 0, z = 0) {
  if (!materials.has(color)) {
    materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.82 }));
  }
  const piece = new THREE.Mesh(geometry, materials.get(color));
  piece.position.set(x, y, z);
  parent.add(piece);
  return piece;
}

function box(parent, color, x, y, z, width, height, depth) {
  const shortest = Math.min(width, height, depth);
  const geometry = shortest < .055 ? new THREE.BoxGeometry(width, height, depth)
    : new RoundedBoxGeometry(width, height, depth, 1, Math.min(.15, shortest * .34));
  return mesh(parent, geometry, color, x, y, z);
}

function oval(parent, color, x, y, z, width, height, depth) {
  const piece = mesh(parent, new THREE.SphereGeometry(1, 12, 8), color, x, y, z);
  piece.scale.set(width, height, depth);
  return piece;
}

function cylinder(parent, color, x, y, z, top, bottom, height, sides = 12) {
  return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, sides), color, x, y, z);
}

const arrowShape = new THREE.Shape();
arrowShape.moveTo(-.25, -.18);
arrowShape.lineTo(0, .035);
arrowShape.lineTo(.25, -.18);
arrowShape.lineTo(.25, -.015);
arrowShape.lineTo(0, .20);
arrowShape.lineTo(-.25, -.015);
arrowShape.closePath();
const arrowGeometry = new THREE.ShapeGeometry(arrowShape).rotateX(-Math.PI / 2);

function floorArrow(parent, color, x, y, z, angle, scale = 1) {
  const arrow = mesh(parent, arrowGeometry, color, x, y, z);
  arrow.rotation.y = angle;
  arrow.scale.setScalar(scale);
}

function shadow(parent, radius, depth = 1) {
  const spot = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), new THREE.MeshBasicMaterial({
    color: 0x142621, transparent: true, opacity: 0.19, depthWrite: false,
  }));
  spot.name = 'ground-shadow';
  spot.rotation.x = -Math.PI / 2;
  spot.scale.y = depth;
  spot.position.y = 0.025;
  parent.add(spot);
}

function person(style, seated = false) {
  const rig = createCharacter(style);
  if (!seated) shadow(rig, .39, .75);
  poseCharacter(rig, { seated });
  return rig;
}

function wheel(root, x, z, radius, width) {
  cylinder(root, palette.ink, x, radius, z, radius, radius, width).rotation.z = Math.PI / 2;
  cylinder(root, palette.steel, x, radius, z, radius * .55, radius * .55, width + .02).rotation.z = Math.PI / 2;
  const cap = box(root, palette.cream, x, radius, z, width + .033, radius * .82, radius * .21);
  (root.userData.hubcaps ??= []).push(cap);
}

function bike() {
  const root = new THREE.Group();
  shadow(root, .75, 1.3);
  for (const z of [-.58, .6]) wheel(root, 0, z, .277, .16);
  oval(root, palette.teal, 0, .45, 0, .31, .25, .68);
  for (const side of [-1, 1]) {
    oval(root, palette.cream, side * .28, .46, -.12, .032, .062, .22);
    oval(root, palette.glass, side * .34, .96, .40, .087, .068, .055);
  }
  oval(root, palette.deepTeal, 0, .60, .33, .23, .23, .28);
  oval(root, palette.ink, 0, .66, -.25, .23, .08, .33);
  oval(root, palette.gold, 0, .74, .55, .16, .15, .058);
  oval(root, palette.cream, 0, .74, .585, .13, .12, .052).name = 'headlamp';
  box(root, palette.ink, 0, .91, .47, .57, .055, .08);
  box(root, palette.steel, 0, .83, .47, .075, .2, .07);
  return root;
}

function taxi(openRoof = false) {
  const root = new THREE.Group();
  shadow(root, 1, 1.25);
  box(root, palette.deepTeal, 0, .36, 0, 1.06, .43, 1.87);
  box(root, palette.teal, 0, .52, .03, 1.10, .23, 1.74);
  if (openRoof) {
    box(root, palette.glass, 0, .78, .405, .93, .18, .075);
    box(root, palette.gold, 0, .91, .38, .36, .12, .13);
    box(root, 0x526c77, 0, .651, -.15, .88, .045, 1.02);
    for (const x of [-.425, .425]) box(root, palette.teal, x, .745, -.13, .08, .16, 1.1);
  } else {
    box(root, palette.glass, 0, .72, -.12, .91, .36, 1.04);
    box(root, palette.teal, 0, .91, -.15, .91, .06, 1.03);
    box(root, palette.gold, 0, 1.02, -.08, .40, .14, .19);
  }
  box(root, palette.ink, 0, .31, .942, 1.01, .09, .08);
  for (const x of [-.49, .49]) {
    oval(root, palette.teal, x * 1.13, .70, .28, .084, .062, .106);
    box(root, palette.cream, x * 1.11, .48, -.10, .021, .07, 1.06);
    for (const z of [-.60, .61]) wheel(root, x, z, .226, .19);
    box(root, palette.cream, x * .76, .485, .92, .21, .09, .064).name = 'headlamp';
    box(root, 0xe05c4c, x * .78, .50, -.94, .20, .09, .044);
  }
  return root;
}

function parcel() {
  const root = new THREE.Group();
  shadow(root, .52);
  box(root, 0xba8148, 0, .34, 0, .86, .67, .73);
  box(root, 0xe3a969, 0, .687, 0, .87, .05, .74);
  box(root, palette.cream, 0, .72, 0, .22, .015, .75);
  box(root, palette.cream, 0, .54, .373, .22, .31, .012);
  box(root, 0xeee4b0, -.25, .33, .374, .20, .14, .012);
  for (const side of [-1, 1]) {
    box(root, 0xe78270, side * .32, .34, .369, .07, .65, .021);
    box(root, 0xe78270, side * .32, .716, 0, .07, .02, .71);
  }
  return root;
}

function vegetables() {
  const root = new THREE.Group();
  shadow(root, .51, .83);
  box(root, 0x9b6841, 0, .04, 0, .68, .08, .49);
  for (const side of [-1, 1]) {
    for (const y of [.10, .22]) {
      box(root, 0xc28e59, 0, y, side * .235, .68, .087, .036);
      box(root, 0xb7834e, side * .322, y, 0, .045, .087, .47);
    }
  }
  for (const [x, y, z, angle, color] of [
    [-.23, .32, .09, .86, 0x53a848], [.20, .32, -.10, -.78, 0x307957],
    [-.11, .41, -.13, .32, 0x77bf55], [.14, .41, .14, -.42, 0x398648],
    [0, .47, .01, -.12, 0xa4cb61],
  ]) {
    const leaf = oval(root, color, x, y, z, .16, .34, .13);
    leaf.rotation.z = angle;
    const vein = oval(leaf, 0xc6dd91, 0, .14, .94, .14, .57, .06);
    vein.rotation.z = -.1;
  }
  cylinder(root, 0x367850, 0, .15, 0, .12, .08, .26, 8);
  cylinder(root, 0xeac07d, 0, .20, 0, .18, .165, .067, 10);
  oval(root, 0xf1cc8b, .18, .20, .025, .08, .036, .032);
  for (const x of [-.19,.20]) {
    oval(root, 0xf37955, x, .29, .14, .12, .115, .115);
    oval(root, 0x56945c, x, .395, .14, .055, .023, .04);
  }
  return root;
}

function chicken() {
  const root = new THREE.Group();
  shadow(root, .50, .94);
  box(root, 0xb17d4b, 0, .085, 0, .82, .16, .79);
  for (const x of [-.39, .39]) {
    box(root, 0xcaa16a, x, .19, 0, .072, .065, .79);
    box(root, 0xcaa16a, x, .30, 0, .072, .065, .79);
  }
  for (const z of [-.37, .37]) box(root, 0xd5ad75, 0, .22, z, .83, .115, .07);
  const feathers = 0xffebc2;
  root.userData.wings = [];
  oval(root, feathers, 0, .40, -.03, .225, .225, .31);
  oval(root, feathers, 0, .64, .12, .168, .187, .145);
  for (const side of [-1, 1]) {
    const x = side * .15;
    const wing = oval(root, 0xe2ae77, x, .445, -.054, .10, .125, .214);
    wing.rotation.x = .26;
    root.userData.wings.push(wing);
    oval(root, palette.ink, side * .088, .692, .232, .032, .035, .023);
    oval(root, 0xf49b89, side * .116, .65, .222, .039, .018, .016);
    oval(root, feathers, side * .095, .54, -.265, .075, .19, .105).rotation.x = -.38;
  }
  cylinder(root, 0xe3a33b, 0, .646, .27, 0, .073, .112, 4).rotation.x = Math.PI / 2;
  for (const [y, z] of [[.797, .188], [.853, .124], [.817, .064]]) {
    oval(root, 0xe85d4b, 0, y, z, .049, .074, .047);
  }
  return root;
}

function cow() {
  const root = new THREE.Group();
  shadow(root, .54, 1.08);
  const coat = 0xffefd6;
  const spots = 0x30343b;
  box(root, 0xa27249, 0, .065, -.02, .84, .12, 1.03);
  box(root, 0xddb16a, 0, .134, -.02, .75, .032, .93);
  oval(root, coat, 0, .43, -.13, .257, .238, .38);
  oval(root, spots, -.105, .626, -.24, .137, .046, .146).rotation.y = .27;
  oval(root, spots, .099, .606, .024, .115, .053, .12).rotation.y = -.35;
  oval(root, spots, .222, .442, -.226, .041, .116, .136);
  oval(root, coat, 0, .656, .242, .254, .227, .224);
  oval(root, 0xef9f98, 0, .574, .411, .172, .101, .105);
  for (const side of [-1, 1]) {
    for (const z of [-.34, .126]) {
      box(root, coat, side * .155, .245, z, .12, .19, .132);
      box(root, spots, side * .155, .176, z + .015, .133, .065, .155);
    }
    oval(root, spots, side * .234, .744, .225, .139, .057, .085).rotation.z = side * .24;
    oval(root, 0xf3b4a8, side * .277, .755, .274, .069, .026, .037);
    cylinder(root, 0xffda95, side * .131, .847, .193, .008, .039, .142, 8).rotation.z = -side * .36;
    oval(root, spots, side * .108, .713, .437, .034, .043, .023);
    oval(root, palette.cream, side * .108 - .008, .728, .455, .011, .014, .007);
    oval(root, 0x9e5960, side * .067, .591, .501, .024, .016, .012);
  }
  const tail = new THREE.Group();
  tail.position.set(.05, .40, -.46);
  oval(tail, coat, .058, .109, 0, .04, .153, .043).rotation.z = -.64;
  oval(tail, spots, .133, .21, -.021, .046, .043, .048);
  root.add(tail);
  root.userData.tail = tail;
  return root;
}

export function animateCargo(root, time) {
  const { wings, tail } = root.userData;
  if (tail) tail.rotation.y = .7 * Math.sin(time * 3.2);
  if (wings) {
    const flap = Math.max(0, Math.sin(time * 2)) * (.5 + .5 * Math.sin(time * 17));
    wings[0].rotation.z = -.43 * flap;
    wings[1].rotation.z = .43 * flap;
  }
}

function station(type) {
  const root = new THREE.Group();
  const pad = (color) => box(root, color, 0, .05, 0, 2.12, .10, 1.42);
  switch (type) {
    case 'wash': {
      pad(0x286d82);
      box(root, 0x6abac9, 0, .112, 0, 1.88, .024, 1.22);
      for (const x of [-.97, .97]) box(root, 0xa6d9d8, x, .16, 0, .12, .16, 1.37);
      box(root, 0x29516a, 0, .126, .54, 1.58, .03, .16);
      for (let x = -.72; x < .75; x += .13) {
        box(root, 0x8baab1, x, .144, .54, .038, .015, .13);
      }
      for (const [x, z, width, depth] of [
        [-.47, .10, .29, .21], [-.19, .19, .20, .15], [.42, -.08, .26, .22], [.55, .16, .15, .12],
      ]) {
        oval(root, 0x3fa5d3, x, .129, z, width, .014, depth);
        oval(root, 0xd7f8f9, x + .045, .145, z - .025, width * .42, .007, .021).rotation.y = -.34;
      }
      for (const side of [-1, 1]) {
        const x = side * .86;
        box(root, 0x327390, x, .53, -.51, .14, .99, .14);
        box(root, 0xc4e3e5, x, .49, -.417, .065, .61, .038);
        const brushX = side * .63;
        cylinder(root, 0x387a93, brushX, .61, -.38, .079, .079, .81);
        for (let i = 0; i < 5; i += 1) {
          const color = i % 2 === 0 ? 0x29a3bf : 0x8cdfde;
          cylinder(root, color, brushX, .34 + i * .115, -.38, .142, .218, .13, 9);
        }
        cylinder(root, palette.gold, brushX, .867, -.38, .143, .143, .067);
      }
      box(root, 0x327390, 0, 1.025, -.51, 1.86, .16, .16);
      for (let i = 0; i < 7; i++) {
        box(root, i % 2 ? 0xfff2cf : 0x67bdd4, (i - 3) * .27, 1.14, -.51, .28, .13, .40);
      }
      box(root, 0xa7e5ed, 0, 1.035, -.416, 1.43, .063, .031);
      const hose = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.94, .66, -.42), new THREE.Vector3(.95, .24, -.22),
        new THREE.Vector3(.93, .16, .17), new THREE.Vector3(.86, .24, .34),
      ]);
      mesh(root, new THREE.TubeGeometry(hose, 12, .029, 6, false), 0x234860);
      root.userData.foam = Array.from({length: 7}, (_, i) => {
        const bubble = oval(root, i % 2 ? 0xd3fff7 : 0x9cebf2, 0, 0, 0, .08, .08, .08);
        bubble.visible = false;
        return bubble;
      });
      box(root, palette.gold, .84, .26, .34, .122, .069, .119).rotation.y = .32;
      break;
    }
    case 'charge': {
      pad(0x5b7f68);
      box(root, palette.cream, 0, .114, .24, .42, .021, .08);
      box(root, palette.teal, 0, .67, -.44, .62, 1.19, .4);
      box(root, palette.ink, 0, .91, -.232, .39, .31, .025);
      box(root, palette.lime, 0, .94, -.215, .25, .12, .012);
      for (const x of [-.095, .095]) oval(root, palette.cream, x, .70, -.236, .033, .041, .018);
      root.userData.beacon = oval(root, palette.gold, 0, 1.32, -.44, .17, .12, .15);
      const cable = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.29, .69, -.42), new THREE.Vector3(.49, .18, -.35),
        new THREE.Vector3(.64, .18, -.22), new THREE.Vector3(.61, .58, -.2),
      ]);
      mesh(root, new THREE.TubeGeometry(cable, 12, .038, 6, false), palette.ink);
      break;
    }
    case 'belt':
      box(root, 0x6a7a71, 0, .19, 0, 2.6, .37, .85);
      for (let x = -1.13; x < 1.19; x += .22) {
        cylinder(root, palette.ink, x, .41, 0, .09, .09, .71, 8).rotation.x = Math.PI / 2;
      }
      for (const z of [-.43, .43]) box(root, palette.steel, 0, .40, z, 2.7, .13, .09);
      for (const x of [-1.30, 1.30]) oval(root, palette.gold, x, .31, .44, .10, .095, .04);
      box(root, 0x455c55, 0, .018, .64, 2.58, .035, .32);
      for (const x of [-.94, -.32, .32, .94]) {
        floorArrow(root, palette.cream, x, .039, .64, -Math.PI / 2, .52);
      }
      break;
    default: {
      const exit = type === 'exit';
      pad(exit ? 0x557f85 : 0x67916d);
      for (const x of [-.88, .88]) box(root, palette.cream, x, .43, -.48, .13, .79, .13);
      for (const x of [-.88, .88]) {
        cylinder(root, exit ? 0xd5795f : 0x418d72, x, .21, -.48, .13, .17, .31);
        oval(root, exit ? 0xffb36e : 0xa8df83, x, .91, -.48, .12, .12, .12);
      }
      for (let i = 0; i < 8; i += 1) {
        const color = i % 2 ? palette.cream : exit ? palette.ink : palette.lime;
        box(root, color, -.77 + i * .22, .8, -.48, .222, .115, .12);
      }
      for (const z of [-.25, .09, .43]) {
        floorArrow(root, exit ? palette.cream : palette.lime, 0, .105, z, exit ? 0 : Math.PI, .83);
      }
      break;
    }
  }
  return root;
}

const entries = {
  ti: ['Tí Điện', 'Tóc nhọn, áo xanh nước biển và đai dụng cụ.', () => person('ti')],
  na: ['Na Nước', 'Tóc đuôi ngựa, dây buộc tóc và tạp dề đỏ.', () => person('na')],
  hung: ['Hùng Búa', 'Đồng phục tím, mũ bảo hộ tím có vành sáng.', () => person('hung')],
  thao: ['Chị Thảo', 'Tóc bob rẽ ngôi, kính gọng đậm, đồng phục vàng và bảng kẹp ca trực.', () => person('thao')],
  bike: ['Xe máy điện', 'Hai bánh lộ rõ, thân ngắn, đèn tròn. Dáng khác ô tô ngay cả khi thu nhỏ.', bike],
  taxi: ['VF 5 Taxi', 'Concept hatchback teal, mui thấp và biển taxi vàng dễ thấy từ hướng nhìn 3/4.', taxi],
  customer: ['Khách đi làm', 'Sơ mi, cà vạt và cặp công sở cầm tay. Chiếm 1 chỗ khách.', () => person('customer')],
  schoolgirl: ['Nữ sinh', 'Áo trắng cổ thủy thủ, váy xanh đậm, tóc đuôi ngựa và sổ tay. Chiếm 1 chỗ khách.', () => person('schoolgirl')],
  schoolboy: ['Nam sinh', 'Áo trắng, quần sẫm, khăn quàng đỏ và ba lô xanh. Chiếm 1 chỗ khách.', () => person('schoolboy')],
  streetKid: ['Boi phố', 'Mũ đội ngược, áo khoác tím sẫm, cầm phóng lợn kiểu hoạt hình. Chiếm 1 chỗ khách.', () => person('streetKid')],
  marketGuest: ['Khách đi chợ', 'Nón lá và giỏ đan để nhận ra từ trên cao. Chiếm 1 chỗ khách.', () => person('marketGuest')],
  tourist: ['Khách du lịch', 'Mũ lưỡi trai và vali kéo. Vali đi cùng khách; cả đơn chiếm 1 chỗ khách.', () => person('tourist')],
  parcel: ['Thùng carton', 'Thùng có băng keo và tem gửi. Chiếm 1 ô hàng.', parcel],
  vegetables: ['Thùng rau', 'Rau xanh trong thùng gỗ thấp. Chiếm 1 ô hàng.', vegetables],
  chicken: ['Gà trong giỏ', 'Mào đỏ và đuôi trắng nhô lên khỏi giỏ thoáng. Chiếm 1 ô hàng.', chicken],
  cow: ['Bò sữa', 'Bò chibi đốm đen, sừng nhỏ và mõm hồng. Chiếm 2 ô hàng, bằng cả sức chứa của xe máy chở hàng.', cow],
  driver: ['Tài xế', 'Áo cùng màu xanh ngọc với thân xe, mũ bảo hiểm có sọc sáng. Tự lên xe ở cổng xuất đúng luồng.', () => person('driver')],
  intake: ['Cổng nhập', 'Mũi tên xanh trên nền chỉ hướng xe vào sân, từ thanh chắn về phía trong.', () => station('intake')],
  wash: ['Bồn rửa', 'Khung xanh nước, hai chổi trụ, vòi xịt và sàn ướt có rãnh thoát nước. Mép trước để trống cho thao tác cọ.', () => station('wash')],
  charge: ['Trụ sạc', 'Vỏ teal, màn hình sáng, cáp lộ rõ; đèn báo pin có thể gắn ngay trên thân trụ.', () => station('charge')],
  belt: ['Băng chuyền', 'Mũi tên trên nền chỉ chiều trôi về cuối băng. Ống lăn và gờ thép giữ dáng dễ nhận ra.', () => station('belt')],
  exit: ['Cổng xuất', 'Mũi tên sáng trên nền dẫn xe qua thanh chắn caro ra khỏi sân. Cổng theo luồng có thêm biểu tượng riêng.', () => station('exit')],
};

const customerKeys = ['customer', 'schoolgirl', 'schoolboy', 'streetKid', 'marketGuest', 'tourist'];
const cargoSlots = { parcel: 1, vegetables: 1, chicken: 1, cow: 2 };
const staffKeys = ['ti', 'na', 'hung', 'thao'];

function staffPose(staffKey, carryMode, orderKey, orderScale = 1) {
  const staff = person(staffKey);
  const mount = staff.userData.rig.socket;
  poseCharacter(staff, { mode: carryMode, heavy: orderKey === 'cow' });
  if (carryMode === 'passenger') {
    const guest = person(orderKey, true);
    guest.scale.setScalar(orderScale);
    mount.add(guest);
  } else if (carryMode === 'cargo') {
    const cargo = entries[orderKey][2]();
    cargo.getObjectByName('ground-shadow').visible = false;
    cargo.scale.setScalar(orderScale);
    mount.add(cargo);
  }
  return staff;
}

function playtestVehicle(type, orders, departing) {
  const isBike = type === 'bike';
  const root = isBike ? bike() : taxi(orders.length > 0 || departing);
  if (departing) {
    const driver = person('driver', true);
    driver.name = 'boarded-driver';
    driver.scale.setScalar(isBike ? .62 : .25);
    driver.position.set(isBike ? 0 : -.24, isBike ? .46 : .65, .13);
    root.add(driver);
    for (const lamp of root.getObjectsByProperty('name', 'headlamp')) {
      lamp.material = lamp.material.clone();
      lamp.material.emissive.setHex(0xffe7a0);
      lamp.material.emissiveIntensity = 1.4;
    }
  }
  let used = 0;
  for (const [index, order] of orders.entries()) {
    const isGuest = order.kind === 'customer';
    const load = isGuest ? person(order.style, true) : entries[order.style][2]();
    if (!isGuest) load.getObjectByName('ground-shadow').visible = false;
    if (isBike) {
      load.scale.setScalar(isGuest ? .55 : .34);
      load.position.set(isGuest ? 0 : (index ? .18 : -.14), .55, -.53);
    } else if (isGuest) {
      load.scale.setScalar(.25);
      const [x, z] = [[.23, -.38], [-.23, -.38], [.23, .14]][index];
      load.position.set(x, .65, z);
    } else {
      load.scale.setScalar(order.slots === 2 ? .32 : .23);
      load.position.set((used % 3 - 1) * .23 + (order.slots === 2 ? .08 : 0), .68, -.39 + Math.floor(used / 3) * .37);
    }
    root.add(load);
    used += order.slots;
  }
  return root;
}

function stage(host, verticalSpan, eye) {
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.prepend(renderer.domElement);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 80);
  camera.position.set(...eye);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xfff8e6, 0x748f83, 2.2));
  const key = new THREE.DirectionalLight(0xffecd1, 2.15);
  key.position.set(-5, 9, 8);
  scene.add(key);
  const result = {
    scene, camera,
    resize() {
      const { clientWidth: width, clientHeight: height } = host;
      if (!width || !height) return;
      const halfHeight = verticalSpan * .5;
      const halfWidth = halfHeight * width / height;
      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    },
    render() { renderer.render(scene, camera); },
  };
  result.resize();
  return result;
}

function populateArena(scene, withSamples = true, layout) {
  scene.background = new THREE.Color(0x64958a);
  box(scene, 0xd9bb91, 0, -.20, 0, 7.87, .34, 11);
  box(scene, 0xacbda0, 0, -.06, 0, 7.8, .10, 10.9);
  box(scene, 0x718b91, 0, .005, .32, 7.8, .02, 1.45);
  for (let x = -3.55; x <= 3.6; x += .92) box(scene, 0xd5d5aa, x, .02, .30, .45, .015, .05);
  for (const x of [-3.09, 3.09]) {
    for (const z of [-.16, .11, .38, .65, .92]) box(scene, 0xf2ddaf, x, .031, z, .54, .017, .125);
  }
  for (const x of [-3.86, 3.86]) box(scene, 0xb6c1a6, x, .055, 0, .17, .14, 10.9);
  for (const x of [-3.42, 3.43]) {
    for (const z of [-4.69, 4.83]) {
      cylinder(scene, 0x985f46, x, .17, z, .23, .19, .34);
      oval(scene, 0x73a86d, x, .49, z, .33, .30, .32);
      oval(scene, 0x9cc578, x - .13, .64, z, .21, .19, .21);
      oval(scene, 0xf5a16e, x + .13, .59, z + .19, .075, .077, .075);
    }
  }
  const anchors = {};
  const stations = {};
  const place = (key, x, z, angle, labelHeight) => {
    const object = entries[key][2]();
    stations[key] = object;
    object.position.set(x, 0, z);
    object.rotation.y = angle;
    scene.add(object);
    if (labelHeight) anchors[key] = new THREE.Vector3(x, labelHeight, z);
  };
  const exit = layout?.export.position ?? { x: 0, z: -4.28 };
  const charger = layout?.charger.position ?? { x: -2.12, z: -1.92 };
  const wash = layout?.wash.position ?? { x: 2.08, z: -1.9 };
  const intake = layout?.intake.position ?? { x: -2.15, z: 3.18 };
  const belt = layout?.conveyor.position ?? { x: 1.62, z: 3.74 };
  place('exit', exit.x, exit.z, 0, 1.16);
  place('charge', charger.x, charger.z, 0, 1.48);
  place('wash', wash.x, wash.z, 0);
  anchors.wash = new THREE.Vector3(wash.x, 1.3, wash.z - .53);
  place('intake', intake.x, intake.z, Math.PI / 2, 1.25);
  place('belt', belt.x, belt.z, 0);
  anchors.belt = new THREE.Vector3(belt.x, .12, belt.z + 1.29);
  if (!withSamples) return { anchors, stations };
  place('taxi', -1.96, -1.47, 0);
  place('bike', -2.15, 3.79, Math.PI / 2);
  const guestSlot = new THREE.Group();
  guestSlot.position.set(1.02, .47, 3.63);
  guestSlot.rotation.y = -.18;
  const cargoSlot = new THREE.Group();
  cargoSlot.position.set(2.23, .47, 3.67);
  cargoSlot.rotation.y = .18;
  const staffSlot = new THREE.Group();
  staffSlot.position.set(-.61, 0, 1.13);
  staffSlot.rotation.y = -.55;
  scene.add(guestSlot, cargoSlot, staffSlot);
  anchors.customer = new THREE.Vector3(1.02, 2.45, 3.63);
  anchors.parcel = new THREE.Vector3(2.23, 1.63, 3.67);
  anchors['cargo-size'] = new THREE.Vector3(2.91, 1.41, 3.67);
  return { anchors, guestSlot, cargoSlot, staffSlot };
}

function positionOverlay(element, projected) {
  element.style.left = `${(projected.x + 1) * 50}%`;
  element.style.top = `${(1 - projected.y) * 50}%`;
}

export { entries, person, bike, taxi, cylinder, staffKeys, customerKeys, cargoSlots, playtestVehicle, populateArena, positionOverlay, staffPose, stage };
