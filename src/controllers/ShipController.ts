import * as THREE from 'three';
import { OrbitalEngine } from '../physics/OrbitalEngine';
import { CelestialId, ShuttleState } from '../types/simulation';
import { LockTargetInfo } from '../ui/MissionHUD';

export type LockTargetId = CelestialId | 'station' | null;

export interface ShipFlightFrame {
  torqueInput: THREE.Vector3;
  extraAccelKmS2: THREE.Vector3;
  visualThrottle: number;
  isBoosting: boolean;
  isMatchingVelocity: boolean;
  isGravityAligned: boolean;
}

export class ShipController {
  public readonly keysPressed = new Set<string>();
  public lockedTargetId: LockTargetId = null;
  public isPointerLocked = false;

  /** Smooth mouse-steer lag offsets for chase-camera spring feel */
  public readonly chaseLag = new THREE.Vector2(0, 0);

  private mouseDeltaX = 0;
  private mouseDeltaY = 0;
  private readonly mouseSensitivity = 0.0022;

  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpRelVel = new THREE.Vector3();
  private readonly tmpRadialOut = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpTargetQuat = new THREE.Quaternion();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (this.isTyping(e.target)) return;
      this.keysPressed.add(e.code);
      if (e.code === 'Space' && this.isPointerLocked) {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysPressed.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysPressed.clear();
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      if (!this.isPointerLocked) {
        this.mouseDeltaX = 0;
        this.mouseDeltaY = 0;
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked) return;
      this.mouseDeltaX += e.movementX;
      this.mouseDeltaY += e.movementY;
    });
  }

  private isTyping(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  public requestPointerLock(): void {
    if (!this.isPointerLocked && this.canvas.requestPointerLock) {
      this.canvas.requestPointerLock();
    }
  }

  public exitPointerLock(): void {
    if (this.isPointerLocked && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  public setLockedTarget(id: LockTargetId): void {
    this.lockedTargetId = id;
  }

  /**
   * Locks onto the celestial body or Space Station closest to the center of the screen
   * (or clears lock if already locked to that target).
   */
  public lockClosestToCrosshair(
    camera: THREE.Camera,
    engine: OrbitalEngine,
    stationScenePos: THREE.Vector3,
    toScenePos: (worldVis: THREE.Vector3, out?: THREE.Vector3) => THREE.Vector3
  ): LockTargetId {
    let bestId: LockTargetId = null;
    let bestScore = 0.28; // max normalized screen radius from center

    const checkCandidate = (id: Exclude<LockTargetId, null>, scenePos: THREE.Vector3) => {
      this.tmpProj.copy(scenePos).project(camera);
      if (this.tmpProj.z > 1 || this.tmpProj.z < -1) return;
      const distFromCenter = Math.hypot(this.tmpProj.x, this.tmpProj.y);
      if (distFromCenter < bestScore) {
        bestScore = distFromCenter;
        bestId = id;
      }
    };

    checkCandidate('station', stationScenePos);

    const bodyScenePos = new THREE.Vector3();
    for (const body of engine.orderedBodies) {
      toScenePos(body.visualPosition, bodyScenePos);
      checkCandidate(body.config.id, bodyScenePos);
    }

    this.lockedTargetId = bestId === this.lockedTargetId ? null : bestId;
    return this.lockedTargetId;
  }

  /**
   * Computes Sebastian Lague / Outer Wilds style 6-DOF flight controls,
   * distance-scaled cruise boost, Match Velocity, and Surface Gravity Alignment.
   */
  public computeFlightFrame(
    shuttle: ShuttleState,
    dtVisualSec: number,
    engine: OrbitalEngine,
    autopilotActive: boolean
  ): ShipFlightFrame {
    const torqueInput = new THREE.Vector3(0, 0, 0);
    const extraAccelKmS2 = new THREE.Vector3(0, 0, 0);

    if (!shuttle.operational || shuttle.docked || autopilotActive) {
      this.mouseDeltaX = 0;
      this.mouseDeltaY = 0;
      this.chaseLag.lerp(new THREE.Vector2(0, 0), Math.min(1, dtVisualSec * 8));
      return {
        torqueInput,
        extraAccelKmS2,
        visualThrottle: shuttle.throttle,
        isBoosting: false,
        isMatchingVelocity: false,
        isGravityAligned: false
      };
    }

    // 1. Pointer Lock Mouse Steering (Yaw + Pitch) & Q/E Roll
    const yawDelta = -this.mouseDeltaX * this.mouseSensitivity;
    const pitchDelta = this.mouseDeltaY * this.mouseSensitivity;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;

    if (Math.abs(yawDelta) > 1e-6 || Math.abs(pitchDelta) > 1e-6) {
      shuttle.sasMode = 'OFF';
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawDelta);
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchDelta);
      shuttle.quaternion.multiply(qYaw).multiply(qPitch).normalize();

      this.chaseLag.x = THREE.MathUtils.clamp(this.chaseLag.x + yawDelta * 3.5, -0.32, 0.32);
      this.chaseLag.y = THREE.MathUtils.clamp(this.chaseLag.y + pitchDelta * 3.5, -0.24, 0.24);
    }
    this.chaseLag.lerp(new THREE.Vector2(0, 0), Math.min(1, dtVisualSec * 6.5));

    const rollLeft = this.keysPressed.has('KeyQ');
    const rollRight = this.keysPressed.has('KeyE');
    if (rollLeft) torqueInput.z -= 1.5;
    if (rollRight) torqueInput.z += 1.5;

    if (rollLeft || rollRight) {
      shuttle.sasMode = 'OFF';
    } else if (shuttle.sasMode === 'OFF') {
      shuttle.angularVelocity.multiplyScalar(Math.max(0, 1 - dtVisualSec * 8.0));
    }

    // 2. Local Spacecraft Basis Vectors (+Z forward, +Y up, +X left/right)
    this.tmpForward.set(0, 0, 1).applyQuaternion(shuttle.quaternion).normalize();
    this.tmpUp.set(0, 1, 0).applyQuaternion(shuttle.quaternion).normalize();
    this.tmpRight.set(1, 0, 0).applyQuaternion(shuttle.quaternion).normalize();

    // 3. 6-DOF Thruster Inputs
    const fwd = (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp') ? 1 : 0) -
                (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown') ? 1 : 0);
    const strafe = (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft') ? 1 : 0) -
                   (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight') ? 1 : 0);
    const vertical = (this.keysPressed.has('Space') ? 1 : 0) -
                     (this.keysPressed.has('ControlLeft') || this.keysPressed.has('ControlRight') ? 1 : 0);
    const isBoosting = this.keysPressed.has('ShiftLeft') || this.keysPressed.has('ShiftRight');

    // 4. Distance-Scaled Thrust & Interplanetary Cruise Boost
    const soi = engine.findDominantSOI(shuttle.positionKm);
    const distFromCenterKm = shuttle.positionKm.distanceTo(soi.positionKm);
    const altKm = Math.max(0, distFromCenterKm - soi.config.radiusKm);

    // Precise near surfaces (~0.08 km/s²), scales smoothly in deep space for fun interplanetary travel
    const baseAccelKmS2 = 0.08 + Math.min(1.5, altKm * 0.00018);
    const boostMult = isBoosting ? 1 + Math.min(850, 4 + altKm * 0.0045) : 1;
    const thrustMagKmS2 = baseAccelKmS2 * boostMult;

    if (fwd !== 0) {
      extraAccelKmS2.addScaledVector(this.tmpForward, fwd * thrustMagKmS2);
    }
    if (strafe !== 0) {
      extraAccelKmS2.addScaledVector(this.tmpRight, strafe * baseAccelKmS2 * (isBoosting ? 2.5 : 1.0));
    }
    if (vertical !== 0) {
      extraAccelKmS2.addScaledVector(this.tmpUp, vertical * baseAccelKmS2 * (isBoosting ? 2.5 : 1.0));
    }

    // Drive RCS puff flags for visual feedback
    shuttle.rcsFiring.pitchUp = vertical > 0;
    shuttle.rcsFiring.pitchDown = vertical < 0 || fwd < 0;
    shuttle.rcsFiring.yawLeft = strafe > 0;
    shuttle.rcsFiring.yawRight = strafe < 0;
    shuttle.rcsFiring.rollLeft = rollLeft;
    shuttle.rcsFiring.rollRight = rollRight;

    // 5. Match Velocity (Hold M or C)
    const isMatchingVelocity = this.keysPressed.has('KeyM') || this.keysPressed.has('KeyC');
    if (isMatchingVelocity) {
      const refVelKmS = this.getReferenceVelocityKmS(shuttle, engine);
      this.tmpRelVel.subVectors(shuttle.velocityKmS, refVelKmS);
      const relSpeed = this.tmpRelVel.length();

      if (relSpeed > 0.0005) {
        const stopAccel = Math.min(relSpeed / Math.max(dtVisualSec, 0.016), Math.max(0.45, relSpeed * 3.8));
        extraAccelKmS2.addScaledVector(this.tmpRelVel.normalize(), -stopAccel);
        shuttle.rcsFiring.translateSep = true;
      } else {
        shuttle.velocityKmS.copy(refVelKmS);
        shuttle.rcsFiring.translateSep = false;
      }
    } else if (shuttle.undockingTimerSec <= 0) {
      shuttle.rcsFiring.translateSep = false;
    }

    // 6. Surface Gravity Alignment (Hold G or automatic below 1.4x planet radius)
    const nearSurface = soi.config.id !== 'sun' && distFromCenterKm < soi.config.radiusKm * 1.4;
    const isGravityAligned = this.keysPressed.has('KeyG') || nearSurface;
    if (isGravityAligned && soi.config.id !== 'sun') {
      this.tmpRadialOut.subVectors(shuttle.positionKm, soi.positionKm).normalize();
      this.tmpQuat.setFromUnitVectors(this.tmpUp, this.tmpRadialOut);
      this.tmpTargetQuat.copy(this.tmpQuat).multiply(shuttle.quaternion).normalize();
      const alignSpeed = this.keysPressed.has('KeyG') ? 5.5 : 2.2;
      shuttle.quaternion.slerp(this.tmpTargetQuat, Math.min(1, dtVisualSec * alignSpeed)).normalize();
    }

    // 7. Visual Throttle for Exhaust Plumes & Camera Shake
    // Keep shuttle.throttle at 0 so OrbitalEngine.stepShuttleRK4 doesn't double-apply forward thrust;
    // instead, pass visualThrottle to ShuttleFleet for plumes and nozzle glow.
    shuttle.throttle = 0;
    const visualThrottle =
      fwd > 0 ? (isBoosting ? 1.0 : 0.7) : isMatchingVelocity && extraAccelKmS2.lengthSq() > 0.001 ? 0.35 : 0;

    return {
      torqueInput,
      extraAccelKmS2,
      visualThrottle,
      isBoosting: isBoosting && (fwd !== 0 || strafe !== 0 || vertical !== 0),
      isMatchingVelocity,
      isGravityAligned
    };
  }

  private getReferenceVelocityKmS(shuttle: ShuttleState, engine: OrbitalEngine): THREE.Vector3 {
    if (this.lockedTargetId === 'station') {
      return engine.getStationState(engine.simTimeSec).velocityKmS;
    }
    if (this.lockedTargetId) {
      const body = engine.bodies.get(this.lockedTargetId);
      if (body) return body.velocityKmS;
    }
    return engine.findDominantSOI(shuttle.positionKm).velocityKmS;
  }

  /**
   * Builds the LockTargetInfo payload for the Apple Liquid Glass Lock-On Reticle.
   */
  public getLockTargetInfo(
    shuttle: ShuttleState,
    engine: OrbitalEngine,
    stationScenePos: THREE.Vector3,
    toScenePos: (worldVis: THREE.Vector3, out?: THREE.Vector3) => THREE.Vector3
  ): LockTargetInfo | null {
    if (!this.lockedTargetId) return null;

    if (this.lockedTargetId === 'station') {
      const st = engine.getStationState(engine.simTimeSec);
      const distKm = shuttle.positionKm.distanceTo(st.positionKm);
      const relSpeedMs = shuttle.velocityKmS.distanceTo(st.velocityKmS) * 1000;
      return {
        name: 'Orbital Space Station',
        worldPosition: stationScenePos.clone(),
        distanceKm: distKm,
        relativeSpeedMs: relSpeedMs
      };
    }

    const body = engine.bodies.get(this.lockedTargetId);
    if (!body) return null;

    const distKm = Math.max(0, shuttle.positionKm.distanceTo(body.positionKm) - body.config.radiusKm);
    const relSpeedMs = shuttle.velocityKmS.distanceTo(body.velocityKmS) * 1000;
    return {
      name: body.config.name,
      worldPosition: toScenePos(body.visualPosition, new THREE.Vector3()),
      distanceKm: distKm,
      relativeSpeedMs: relSpeedMs
    };
  }
}