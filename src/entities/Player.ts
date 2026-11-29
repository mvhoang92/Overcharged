import * as THREE from 'three';
import { CONFIG } from '../config';
import type { InputState } from '../systems/InputSystem';
import type { Vehicle } from './Vehicle';
import type { CustomerGoods } from './CustomerGoods';
import { Assets } from '../game/Assets';

export class Player {
  readonly group: THREE.Group;
  carrying: Vehicle | CustomerGoods | null = null;
  stunnedUntil = 0;
  private modelRoot: THREE.Group;
  private mixer: THREE.AnimationMixer;
  private walkAction: THREE.AnimationAction;
  private idleAction: THREE.AnimationAction;
  private facingVec = new THREE.Vector2(0, 1);
  private dashUntil = 0;
  private dashCooldownUntil = 0;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    const { root, animations } = Assets.instantiate('character', 1.7);
    this.modelRoot = root;
    this.group.add(root);
    this.group.add(Assets.blobShadow(0.45));
    this.group.position.set(-4, 0, 2);
    scene.add(this.group);

    this.mixer = new THREE.AnimationMixer(root);
    const walkClip = animations.find((a) => a.name === 'walk');
    const idleClip = animations.find((a) => a.name === 'idle');
    this.walkAction = this.mixer.clipAction(walkClip ?? animations[0]);
    this.idleAction = this.mixer.clipAction(idleClip ?? animations[0]);
    this.idleAction.play();
  }

  get position(): { x: number; z: number } {
    return { x: this.group.position.x, z: this.group.position.z };
  }

  get facing(): { x: number; z: number } {
    return { x: this.facingVec.x, z: this.facingVec.y };
  }

  update(input: InputState, dtSec: number, nowMs: number): void {
    this.mixer.update(dtSec);
    if (nowMs < this.stunnedUntil) return;

    if (input.dashJustPressed && nowMs >= this.dashCooldownUntil) {
      this.dashUntil = nowMs + CONFIG.dashDurationMs;
      this.dashCooldownUntil = nowMs + CONFIG.dashCooldownMs;
    }

    const speed = this.carrying ? CONFIG.playerSpeed * CONFIG.carrySpeedFactor : CONFIG.playerSpeed;
    let vx: number;
    let vz: number;
    if (nowMs < this.dashUntil) {
      vx = this.facingVec.x * CONFIG.dashSpeed;
      vz = this.facingVec.y * CONFIG.dashSpeed;
    } else {
      vx = input.move.x * speed;
      vz = input.move.y * speed;
      if (input.move.x !== 0 || input.move.y !== 0) {
        this.facingVec.set(input.move.x, input.move.y).normalize();
      }
    }

    const moving = vx !== 0 || vz !== 0;
    if (moving) {
      this.modelRoot.rotation.y = Math.atan2(this.facingVec.x, this.facingVec.y);
      if (!this.walkAction.isRunning()) {
        this.idleAction.stop();
        this.walkAction.play();
      }
    } else if (!this.idleAction.isRunning()) {
      this.walkAction.stop();
      this.idleAction.play();
    }

    this.group.position.x = THREE.MathUtils.clamp(
      this.group.position.x + vx * dtSec,
      -CONFIG.mapHalfWidth,
      CONFIG.mapHalfWidth,
    );
    this.group.position.z = THREE.MathUtils.clamp(
      this.group.position.z + vz * dtSec,
      -CONFIG.mapHalfDepth,
      CONFIG.mapHalfDepth,
    );
  }
}
