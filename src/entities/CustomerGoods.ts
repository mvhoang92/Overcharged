import * as THREE from 'three';
import type { ConveyorEntity } from '../core/ConveyorSystem';
import { makeLabel } from '../ui/label3d';
import { Assets } from '../game/Assets';

export class CustomerGoods {
  readonly data: ConveyorEntity;
  readonly group: THREE.Group;
  private bubble: THREE.Sprite;

  constructor(scene: THREE.Scene, x: number, z: number, data: ConveyorEntity) {
    this.data = data;
    this.group = new THREE.Group();
    const isCustomer = data.kind === 'customer';
    if (isCustomer) {
      const tint = data.tier === 'vip' ? 0xffd700 : 0xffffff;
      const { root } = Assets.instantiate('character', 1.1, tint);
      this.group.add(root);
      this.group.add(Assets.blobShadow(0.35));
    } else {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.55, 0.55),
        new THREE.MeshStandardMaterial({ color: data.tier === 'vip' ? 0xf1c40f : 0xd9a066 }),
      );
      box.position.y = 0.28;
      this.group.add(box);
      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.12, 0.58),
        new THREE.MeshStandardMaterial({ color: 0xffffff }),
      );
      tape.position.y = 0.28;
      this.group.add(tape);
      this.group.add(Assets.blobShadow(0.35));
    }
    this.group.position.set(x, 0, z);
    scene.add(this.group);

    const reqLabel = data.vehicleReq === 'car' ? 'Ô TÔ' : 'XE MÁY';
    const kindLabel = isCustomer ? 'KHÁCH' : 'HÀNG';
    const tierLabel = data.tier === 'vip' ? ' VIP' : '';
    this.bubble = makeLabel(`${kindLabel}${tierLabel} · ${reqLabel}`);
    this.bubble.position.set(0, 1.6, 0);
    this.group.add(this.bubble);
  }

  get position(): { x: number; z: number } {
    return { x: this.group.position.x, z: this.group.position.z };
  }

  setPosition(x: number, z: number): void {
    this.group.position.x = x;
    this.group.position.z = z;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    });
  }
}
