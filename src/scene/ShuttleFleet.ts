import * as THREE from 'three';
import { OrbitalEngine } from '../physics/OrbitalEngine';
import { createExhaustPlumeMaterial } from '../shaders/earthShader';
import { CelestialId, HohmannTransferPlan, ShuttleId, ShuttleState } from '../types/simulation';
import { loadNormalizedShuttle } from '../utils/modelLoader';
import { OrbitalSpaceStation } from './SpaceStation';

interface ShuttleVisualRig {
  state: ShuttleState;
  group: THREE.Group;
  engineGlowMeshes: THREE.Mesh[];
  plumeMaterials: THREE.ShaderMaterial[];
  plumeMeshes: THREE.Mesh[];
  trajectoryLine: THREE.Line;
  soiMarker: THREE.Mesh;
  closestApproachMarker: THREE.Mesh;
}

export class ShuttleFleetManager {
  public readonly group = new THREE.Group();
  public readonly shuttles = new Map<ShuttleId, ShuttleState>();
  public readonly rigs = new Map<ShuttleId, ShuttleVisualRig>();
  public activeShuttleId: ShuttleId = 'shuttle_a';
  public targetBodyId: CelestialId | null = 'moon';
  public transferPlan: HohmannTransferPlan | null = null;

  // Pooled cold-gas RCS particle puff system
  private rcsPoints!: THREE.Points;
  private rcsPositions!: Float32Array;
  private rcsVelocities!: Float32Array;
  private rcsAges!: Float32Array;
  private rcsCursor = 0;
  private readonly rcsPoolSize = 180;

  private elapsedSec = 0;
  private cameraShake = 0;

  constructor(
    private readonly engine: OrbitalEngine,
    private readonly station: OrbitalSpaceStation,
    private readonly envMap: THREE.Texture | null
  ) {
    this.group.name = 'shuttle_fleet_root';
    this.initRCSParticlePool();
  }

  public async initializeFleet(): Promise<void> {
    const specs: Array<{
      id: ShuttleId;
      name: string;
      callsign: string;
      bayId: 'BAY_A' | 'BAY_B' | 'BAY_C';
      operational: boolean;
      maintenanceNote?: string;
    }> = [
      {
        id: 'shuttle_a',
        name: 'OV-105 Endeavour',
        callsign: 'SHUTTLE-A',
        bayId: 'BAY_A',
        operational: true
      },
      {
        id: 'shuttle_b',
        name: 'OV-104 Atlantis',
        callsign: 'SHUTTLE-B',
        bayId: 'BAY_B',
        operational: true
      },
      {
        id: 'shuttle_c',
        name: 'OV-103 Discovery',
        callsign: 'SHUTTLE-C',
        bayId: 'BAY_C',
        operational: false,
        maintenanceNote: 'Thermal Protection Tile Replacement & RCS Thruster Overhaul in Progress'
      }
    ];

    const normalizedShuttleLength = 0.088;

    for (const spec of specs) {
      const state = this.engine.createInitialShuttleState(
        spec.id,
        spec.name,
        spec.callsign,
        spec.bayId,
        spec.operational,
        spec.maintenanceNote
      );
      this.shuttles.set(spec.id, state);

      const loaded = await loadNormalizedShuttle(
        spec.id,
        normalizedShuttleLength,
        this.envMap
      );
      const shuttleGroup = loaded.root;
      shuttleGroup.name = spec.id;

      // Attach 3 Volumetric Shader Exhaust Plumes at aft SSME nozzles (-Z)
      const plumeMaterials: THREE.ShaderMaterial[] = [];
      const plumeMeshes: THREE.Mesh[] = [];
      const plumeOffsets: Array<[number, number, number]> = [
        [0, normalizedShuttleLength * 0.045, -normalizedShuttleLength * 0.52],
        [-normalizedShuttleLength * 0.048, -normalizedShuttleLength * 0.025, -normalizedShuttleLength * 0.53],
        [normalizedShuttleLength * 0.048, -normalizedShuttleLength * 0.025, -normalizedShuttleLength * 0.53]
      ];

      const plumeLen = normalizedShuttleLength * 0.65;
      const plumeGeom = new THREE.ConeGeometry(normalizedShuttleLength * 0.055, plumeLen, 16, 1, true);
      // Translate & rotate so base sits at nozzle (z=0) and tip points -Z (vUv.y = 1 at base, 0 at tip)
      plumeGeom.translate(0, -plumeLen * 0.5, 0);
      plumeGeom.rotateX(-Math.PI / 2);

      for (const [px, py, pz] of plumeOffsets) {
        const pMat = createExhaustPlumeMaterial();
        const pMesh = new THREE.Mesh(plumeGeom, pMat);
        pMesh.position.set(px, py, pz);
        pMesh.visible = false;
        shuttleGroup.add(pMesh);
        plumeMaterials.push(pMat);
        plumeMeshes.push(pMesh);
      }

      // 3D Trajectory Prediction Line + SOI Transition & Closest Approach Markers
      const trajGeom = new THREE.BufferGeometry();
      const trajMat = new THREE.LineBasicMaterial({
        color: spec.id === 'shuttle_a' ? '#38bdf8' : '#34d399',
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      const trajectoryLine = new THREE.Line(trajGeom, trajMat);
      trajectoryLine.visible = false;
      this.group.add(trajectoryLine);

      const soiMarker = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 12),
        new THREE.MeshBasicMaterial({ color: '#e879f9', wireframe: true })
      );
      soiMarker.visible = false;
      this.group.add(soiMarker);

      const closestApproachMarker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: '#fbbf24', wireframe: true })
      );
      closestApproachMarker.visible = false;
      this.group.add(closestApproachMarker);

      this.group.add(shuttleGroup);
      this.rigs.set(spec.id, {
        state,
        group: shuttleGroup,
        engineGlowMeshes: loaded.engineGlowMeshes,
        plumeMaterials,
        plumeMeshes,
        trajectoryLine,
        soiMarker,
        closestApproachMarker
      });
    }

    this.syncDockedShuttlesToStation();
  }

  private initRCSParticlePool(): void {
    this.rcsPositions = new Float32Array(this.rcsPoolSize * 3);
    this.rcsVelocities = new Float32Array(this.rcsPoolSize * 3);
    this.rcsAges = new Float32Array(this.rcsPoolSize);

    for (let i = 0; i < this.rcsPoolSize; i++) {
      this.rcsPositions[i * 3 + 1] = -9999;
      this.rcsAges[i] = 10;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.rcsPositions, 3));

    const mat = new THREE.PointsMaterial({
      color: '#e0f2fe',
      size: 2.8,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });

    this.rcsPoints = new THREE.Points(geom, mat);
    this.rcsPoints.name = 'rcs_cold_gas_puffs';
    this.group.add(this.rcsPoints);
  }

  private emitRCSPuff(worldOrigin: THREE.Vector3, worldJetDir: THREE.Vector3): void {
    const idx = this.rcsCursor;
    this.rcsCursor = (this.rcsCursor + 1) % this.rcsPoolSize;

    this.rcsPositions[idx * 3] = worldOrigin.x;
    this.rcsPositions[idx * 3 + 1] = worldOrigin.y;
    this.rcsPositions[idx * 3 + 2] = worldOrigin.z;

    const speed = 0.06 + Math.random() * 0.04;
    this.rcsVelocities[idx * 3] = worldJetDir.x * speed + (Math.random() - 0.5) * 0.015;
    this.rcsVelocities[idx * 3 + 1] = worldJetDir.y * speed + (Math.random() - 0.5) * 0.015;
    this.rcsVelocities[idx * 3 + 2] = worldJetDir.z * speed + (Math.random() - 0.5) * 0.015;
    this.rcsAges[idx] = 0;
  }

  /**
   * Triggers cinematic undocking sequence for an operational shuttle (A or B).
   * Shuttle C is permanently locked under maintenance.
   */
  public launchShuttle(id: ShuttleId): boolean {
    const shuttle = this.shuttles.get(id);
    if (!shuttle || !shuttle.operational) return false;

    this.activeShuttleId = id;
    if (!shuttle.docked) return true;

    const st = this.engine.getStationState(this.engine.simTimeSec);
    const rig = this.rigs.get(id);

    shuttle.docked = false;
    shuttle.undockingTimerSec = 3.2;
    shuttle.sasMode = 'PROGRADE';
    shuttle.throttle = 0;

    // Inherit exact station orbital position & velocity + small radial/prograde separation impulse
    shuttle.positionKm.copy(st.positionKm).addScaledVector(st.radialOutDir, 0.08);
    shuttle.velocityKmS
      .copy(st.velocityKmS)
      .addScaledVector(st.progradeDir, 0.004)
      .addScaledVector(st.radialOutDir, 0.002);

    if (rig) {
      rig.group.getWorldQuaternion(shuttle.quaternion);
    }

    return true;
  }

  public setTargetBody(targetId: CelestialId | null): void {
    this.targetBodyId = targetId;
    const active = this.shuttles.get(this.activeShuttleId);
    if (active && targetId) {
      this.transferPlan = this.engine.computeHohmannPlan(
        active,
        targetId,
        this.transferPlan
      );
    } else {
      this.transferPlan = null;
    }
  }

  public engageAutoTransfer(): void {
    const active = this.shuttles.get(this.activeShuttleId);
    if (!active || !active.operational || !this.targetBodyId) return;

    if (active.docked) {
      this.launchShuttle(active.id);
    }

    const plan = this.engine.computeHohmannPlan(active, this.targetBodyId);
    if (plan) {
      plan.status = 'DEPARTURE_BURN';
      this.transferPlan = plan;
    }
  }

  public cancelAutoTransfer(): void {
    if (this.transferPlan) {
      this.transferPlan.status = 'IDLE';
    }
    const active = this.shuttles.get(this.activeShuttleId);
    if (active) {
      active.throttle = 0;
      active.sasMode = 'STABILITY';
    }
  }

  public getActiveShuttle(): ShuttleState {
    return this.shuttles.get(this.activeShuttleId)!;
  }

  public getShuttleObject(id: ShuttleId): THREE.Group | undefined {
    return this.rigs.get(id)?.group;
  }

  public getCameraShakeIntensity(): number {
    return this.cameraShake;
  }

  public syncDockedShuttlesToStation(): void {
    this.station.group.updateWorldMatrix(true, true);
    const st = this.engine.getStationState(this.engine.simTimeSec);

    for (const [id, rig] of this.rigs.entries()) {
      const shuttle = rig.state;
      if (!shuttle.docked) continue;

      const bay = this.station.bays.get(shuttle.bayId);
      if (!bay) continue;

      bay.anchor.updateWorldMatrix(true, false);
      bay.anchor.getWorldPosition(rig.group.position);
      bay.anchor.getWorldQuaternion(rig.group.quaternion);
      this.group.worldToLocal(rig.group.position);

      shuttle.positionKm.copy(st.positionKm);
      shuttle.velocityKmS.copy(st.velocityKmS);
      shuttle.quaternion.copy(rig.group.quaternion);
      shuttle.elements = this.engine.computeKeplerianElements(
        shuttle.positionKm,
        shuttle.velocityKmS
      );
      shuttle.remainingDeltaVMs = this.engine.computeRemainingDeltaVMs(shuttle);

      // Keep bay arms closed when operational shuttle is docked
      if (shuttle.bayId === 'BAY_A' || shuttle.bayId === 'BAY_B') {
        this.station.retractBayArms(shuttle.bayId, 0);
      }
    }
  }

public stepAndRender(
    dtSimSec: number,
    dtVisualSec: number,
    manualTorqueInput: THREE.Vector3,
    extraAccelKmS2?: THREE.Vector3,
    visualThrottleOverride?: number
  ): void {
    this.elapsedSec += dtVisualSec;
    this.cameraShake = 0;

    // 1. Keep docked shuttles locked to the Space Station bays
    this.syncDockedShuttlesToStation();

    // 2. Integrate free-flying operational shuttles with physics substepping for high Time Warp
    const maxSubstepSec = 10.0;
    const substeps = dtSimSec > 0 ? Math.min(80, Math.max(1, Math.ceil(dtSimSec / maxSubstepSec))) : 0;
    const subDt = substeps > 0 ? dtSimSec / substeps : 0;

    for (const [id, rig] of this.rigs.entries()) {
      const shuttle = rig.state;

      if (!shuttle.docked) {
        if (shuttle.undockingTimerSec > 0) {
          shuttle.undockingTimerSec = Math.max(0, shuttle.undockingTimerSec - dtVisualSec);
          const progress = 1 - shuttle.undockingTimerSec / 3.2;
          if (shuttle.bayId === 'BAY_A' || shuttle.bayId === 'BAY_B') {
            this.station.retractBayArms(shuttle.bayId, Math.min(1, progress * 2.2));
          }
          shuttle.rcsFiring.translateSep = progress < 0.65;
          if (progress >= 0.68 && progress < 0.96 && shuttle.throttle === 0) {
            shuttle.throttle = 0.65;
          } else if (shuttle.undockingTimerSec === 0 && !this.transferPlan) {
            shuttle.throttle = 0;
            shuttle.rcsFiring.translateSep = false;
          }
        }

        const torque = id === this.activeShuttleId ? manualTorqueInput : new THREE.Vector3();

        for (let s = 0; s < substeps; s++) {
          if (
            id === this.activeShuttleId &&
            this.transferPlan &&
            this.transferPlan.status !== 'IDLE' &&
            this.transferPlan.status !== 'COMPLETE' &&
            this.targetBodyId
          ) {
            const target = this.engine.bodies.get(this.targetBodyId)!;
            const toTarget = target.positionKm.clone().sub(shuttle.positionKm);
            const distKm = toTarget.length();
            const captureDistKm = Math.max(target.config.radiusKm * 3.2, 2400);

            if (distKm <= captureDistKm) {
              const radial = shuttle.positionKm.clone().sub(target.positionKm).normalize();
              const tangent = new THREE.Vector3(-radial.z, 0, radial.x).normalize();
              const vOrb = Math.sqrt(target.config.muKm3s2 / distKm);
              shuttle.velocityKmS.copy(target.velocityKmS).addScaledVector(tangent, vOrb);
              shuttle.throttle = 0;
              shuttle.sasMode = 'PROGRADE';
              this.transferPlan.status = 'COMPLETE';
            } else {
              const dir = toTarget.normalize();
              const targetQuat = new THREE.Quaternion().setFromUnitVectors(
                new THREE.Vector3(0, 0, 1),
                dir
              );
              shuttle.quaternion.slerp(targetQuat, Math.min(1, subDt * 3.0));
              shuttle.throttle = 1.0;

              const cruiseSpeedKmS = Math.min(distKm * 0.35, Math.max(18, distKm / 14));
              const desiredVel = target.velocityKmS.clone().addScaledVector(dir, cruiseSpeedKmS);
              shuttle.velocityKmS.lerp(desiredVel, Math.min(1, subDt * 2.5));
            }
          }

          // Apply 6-DOF manual thrust / cruise boost / Match Velocity delta-v
          if (id === this.activeShuttleId && extraAccelKmS2 && extraAccelKmS2.lengthSq() > 0) {
            shuttle.velocityKmS.addScaledVector(extraAccelKmS2, subDt);
          }

          this.engine.stepShuttleRK4(shuttle, subDt, torque, this.targetBodyId);
        }

        this.engine.physicalKmToVisual(shuttle.positionKm, rig.group.position);
        rig.group.quaternion.copy(shuttle.quaternion);

        shuttle.elements = this.engine.computeKeplerianElements(
          shuttle.positionKm,
          shuttle.velocityKmS
        );

        if (id === this.activeShuttleId) {
          shuttle.prediction = this.engine.predictTrajectory(shuttle, this.targetBodyId, 130);
          this.updateTrajectoryVisuals(rig);
        } else {
          rig.trajectoryLine.visible = false;
          rig.soiMarker.visible = false;
          rig.closestApproachMarker.visible = false;
        }
      } else {
        rig.trajectoryLine.visible = false;
        rig.soiMarker.visible = false;
        rig.closestApproachMarker.visible = false;
      }

      const throttleVis =
        id === this.activeShuttleId && visualThrottleOverride !== undefined
          ? Math.max(shuttle.throttle, visualThrottleOverride)
          : shuttle.throttle;

      this.updateShuttleEffects(rig, dtVisualSec, throttleVis);
    }

    // 4. Advance pooled RCS particles
    for (let i = 0; i < this.rcsPoolSize; i++) {
      if (this.rcsAges[i] < 0.85) {
        this.rcsAges[i] += dtVisualSec;
        this.rcsPositions[i * 3] += this.rcsVelocities[i * 3] * dtVisualSec;
        this.rcsPositions[i * 3 + 1] += this.rcsVelocities[i * 3 + 1] * dtVisualSec;
        this.rcsPositions[i * 3 + 2] += this.rcsVelocities[i * 3 + 2] * dtVisualSec;
      } else {
        this.rcsPositions[i * 3 + 1] = -9999;
      }
    }
    this.rcsPoints.geometry.attributes.position.needsUpdate = true;
  }

  private updateShuttleEffects(
    rig: ShuttleVisualRig,
    dtVisualSec: number,
    throttleOverride?: number
  ): void {
    const shuttle = rig.state;
    const rawThrottle = throttleOverride !== undefined ? throttleOverride : shuttle.throttle;
    const activeThrottle = !shuttle.docked && shuttle.propellantKg > 0.01 ? rawThrottle : 0;

    if (shuttle.id === this.activeShuttleId && activeThrottle > 0.05) {
      this.cameraShake = activeThrottle * 0.0022;
    }

    for (let i = 0; i < rig.plumeMeshes.length; i++) {
      const pMesh = rig.plumeMeshes[i];
      const pMat = rig.plumeMaterials[i];
      pMesh.visible = activeThrottle > 0.01;
      pMat.uniforms.uTime.value = this.elapsedSec;
      pMat.uniforms.uThrottle.value = activeThrottle;
      pMesh.scale.set(
        0.75 + activeThrottle * 0.45,
        0.75 + activeThrottle * 0.45,
        0.4 + activeThrottle * 1.15
      );
    }

    for (const nozzle of rig.engineGlowMeshes) {
      const mat = nozzle.material as THREE.MeshStandardMaterial;
      if (mat && 'emissiveIntensity' in mat) {
        mat.emissiveIntensity = activeThrottle * 2.8;
      }
    }

    const rcs = shuttle.rcsFiring;
    const anyRcs =
      rcs.pitchUp ||
      rcs.pitchDown ||
      rcs.yawLeft ||
      rcs.yawRight ||
      rcs.rollLeft ||
      rcs.rollRight ||
      rcs.translateSep;

    if (!shuttle.docked && anyRcs && dtVisualSec > 0) {
      const worldPos = rig.group.position;
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.group.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.group.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.group.quaternion);

      if (rcs.translateSep || rcs.pitchDown) {
        const nosePort = worldPos.clone().addScaledVector(forward, 0.036).addScaledVector(up, 0.006);
        this.emitRCSPuff(nosePort, up);
      }
      if (rcs.pitchUp) {
        const noseBelly = worldPos.clone().addScaledVector(forward, 0.036).addScaledVector(up, -0.006);
        this.emitRCSPuff(noseBelly, up.clone().negate());
      }
      if (rcs.yawLeft || rcs.rollLeft) {
        const rightPod = worldPos.clone().addScaledVector(right, 0.028).addScaledVector(forward, -0.02);
        this.emitRCSPuff(rightPod, right);
      }
      if (rcs.yawRight || rcs.rollRight) {
        const leftPod = worldPos.clone().addScaledVector(right, -0.028).addScaledVector(forward, -0.02);
        this.emitRCSPuff(leftPod, right.clone().negate());
      }
    }
  }
  
  private updateTrajectoryVisuals(rig: ShuttleVisualRig): void {
    const pred = rig.state.prediction;
    if (pred.points.length >= 2) {
      rig.trajectoryLine.geometry.dispose();
      rig.trajectoryLine.geometry = new THREE.BufferGeometry().setFromPoints(pred.points);
      rig.trajectoryLine.visible = true;
    } else {
      rig.trajectoryLine.visible = false;
    }

    if (pred.soiTransitionPoint) {
      rig.soiMarker.position.copy(pred.soiTransitionPoint);
      rig.soiMarker.visible = true;
    } else {
      rig.soiMarker.visible = false;
    }

    if (pred.closestApproachPoint) {
      rig.closestApproachMarker.position.copy(pred.closestApproachPoint);
      rig.closestApproachMarker.visible = true;
    } else {
      rig.closestApproachMarker.visible = false;
    }
  }
}