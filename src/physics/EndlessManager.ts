import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Sebastian Lague-style Floating Origin manager.
 * Keeps the active spacecraft/camera focus near WebGL scene origin (0, 0, 0)
 * to eliminate 32-bit float jitter and depth-buffer clipping near distant worlds.
 */
export class EndlessManager {
  /** Cumulative world-to-scene offset applied to all registered world roots. */
  public readonly originOffset = new THREE.Vector3(0, 0, 0);

  private readonly thresholdSq: number;
  private readonly tmpScenePos = new THREE.Vector3();
  private readonly tmpShift = new THREE.Vector3();

  constructor(public readonly threshold = 150) {
    this.thresholdSq = threshold * threshold;
  }

  /** Converts a world-space visual coordinate into current floating-origin scene space. */
  public toScenePosition(worldVisualPos: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(worldVisualPos).add(this.originOffset);
  }

  /**
   * Checks whether `focusWorldVisualPos` has drifted past `threshold` from (0, 0, 0).
   * If so, shifts all world roots, the camera, and OrbitControls target together in one frame.
   */
  public update(
    focusWorldVisualPos: THREE.Vector3,
    worldRoots: THREE.Object3D[],
    camera: THREE.Camera,
    controls: OrbitControls
  ): boolean {
    this.tmpScenePos.copy(focusWorldVisualPos).add(this.originOffset);

    if (this.tmpScenePos.lengthSq() <= this.thresholdSq) {
      return false;
    }

    return this.applyShift(this.tmpScenePos.negate(), worldRoots, camera, controls);
  }

  /** Immediately recenters the floating origin on a specific world visual position (e.g. startup). */
  public recenterOn(
    focusWorldVisualPos: THREE.Vector3,
    worldRoots: THREE.Object3D[],
    camera: THREE.Camera,
    controls: OrbitControls
  ): boolean {
    this.tmpScenePos.copy(focusWorldVisualPos).add(this.originOffset);
    if (this.tmpScenePos.lengthSq() < 1e-6) {
      return false;
    }
    return this.applyShift(this.tmpScenePos.negate(), worldRoots, camera, controls);
  }

  private applyShift(
    deltaShift: THREE.Vector3,
    worldRoots: THREE.Object3D[],
    camera: THREE.Camera,
    controls: OrbitControls
  ): boolean {
    this.tmpShift.copy(deltaShift);
    this.originOffset.add(this.tmpShift);

    for (let i = 0; i < worldRoots.length; i++) {
      worldRoots[i].position.copy(this.originOffset);
      worldRoots[i].updateMatrixWorld(true);
    }

    camera.position.add(this.tmpShift);
    controls.target.add(this.tmpShift);
    return true;
  }
}