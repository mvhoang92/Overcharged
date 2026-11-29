import * as THREE from 'three';
import { VehicleStateMachine } from '../core/VehicleStateMachine';
import type { VehicleType } from '../core/types';
import { makeLabel, setLabelText } from '../ui/label3d';
import { Assets } from '../game/Assets';

export class Vehicle {
  readonly model: VehicleStateMachine;
  readonly group: THREE.Group;
  notifiedFull = false;
  private label: THREE.Sprite;

  constructor(scene: THREE.Scene, x: number, z: number, type: VehicleType) {
    this.model = new VehicleStateMachine(type);
    this.group = new THREE.Group();
    const modelKey = type === 'bike' ? 'motorcycle' : 'truck';
    const height = type === 'bike' ? 0.9 : 1.3;
    const { root } = Assets.instantiate(modelKey, height);
    this.group.add(root);
    this.group.add(Assets.blobShadow(type === 'bike' ? 0.55 : 0.8));
    this.group.position.set(x, 0, z);
    scene.add(this.group);
    this.label = makeLabel('');
    this.label.position.set(0, height + 0.5, 0);
    this.group.add(this.label);
  }

  get position(): { x: number; z: number } {
    return { x: this.group.position.x, z: this.group.position.z };
  }

  setPosition(x: number, z: number): void {
    this.group.position.x = x;
    this.group.position.z = z;
  }

  updateLabel(): void {
    const load = this.model.loadedWith ? ' | Đã gắn' : '';
    setLabelText(this.label, `Bẩn ${Math.round(this.model.dirt)}% | Pin ${Math.round(this.model.battery)}%${load}`);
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
