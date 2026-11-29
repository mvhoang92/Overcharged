import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const FILES: Record<string, string> = {
  character: '/models/character.glb',
  motorcycle: '/models/motorcycle.glb',
  truck: '/models/truck-green.glb',
};

export class Assets {
  private static cache = new Map<string, LoadedModel>();

  static async loadAll(): Promise<void> {
    const loader = new GLTFLoader();
    await Promise.all(
      Object.entries(FILES).map(async ([key, url]) => {
        const gltf = await loader.loadAsync(url);
        Assets.cache.set(key, { scene: gltf.scene, animations: gltf.animations });
      }),
    );
  }

  static get(key: string): LoadedModel {
    const m = Assets.cache.get(key);
    if (!m) throw new Error(`Model not loaded: ${key}`);
    return m;
  }

  static instantiate(
    key: string,
    targetHeight: number,
    tint?: number,
  ): { root: THREE.Group; animations: THREE.AnimationClip[] } {
    const { scene, animations } = Assets.get(key);
    const root = skeletonClone(scene) as THREE.Group;
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = targetHeight / size.y;
    root.scale.setScalar(scale);
    const box2 = new THREE.Box3().setFromObject(root);
    root.position.y = -box2.min.y;
    if (tint !== undefined) {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.color.setHex(tint);
          mesh.material = mat;
        }
      });
    }
    return { root, animations };
  }

  static blobShadow(radius: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    return mesh;
  }
}
