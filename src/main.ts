import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShipController } from './controllers/ShipController';

import './styles/hud.css';
import { OrbitalEngine } from './physics/OrbitalEngine';
import { EndlessManager } from './physics/EndlessManager';
import { SolarSystemScene } from './scene/SolarSystem';
import { OrbitalSpaceStation } from './scene/SpaceStation';
import { ShuttleFleetManager } from './scene/ShuttleFleet';
import { MissionHUD } from './ui/MissionHUD';
import { CameraMode, CelestialId, TimeWarpFactor } from './types/simulation';

class OrbitalSpaceflightSimulator {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly worldRoot: THREE.Group;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly shipController: ShipController;

  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outlinePass: OutlinePass;

  private readonly engine: OrbitalEngine;
  private readonly endlessManager: EndlessManager;
  private readonly solarSystem: SolarSystemScene;
  private readonly spaceStation: OrbitalSpaceStation;
  private readonly shuttleFleet: ShuttleFleetManager;
  private readonly hud: MissionHUD;

  private timeWarp: TimeWarpFactor = 1;
  private paused = false;
  private cameraMode: CameraMode = 'station_hangar';
  private previousCameraMode: CameraMode = 'station_hangar';
  private inspectedBodyId: CelestialId | null = null;
  private inspectMaintenanceBayC = false;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2(-99, -99);
  private pointerScreen = { x: 0, y: 0 };
  private hoveredBodyId: CelestialId | null = null;

  private lastFrameMs = performance.now();
  private fleetRefreshAccum = 0;

  private readonly tmpFocusWorld = new THREE.Vector3();
  private readonly tmpSceneTarget = new THREE.Vector3();

  constructor() {
    const canvas = document.getElementById('sim-canvas') as HTMLCanvasElement;
    const hudRoot = document.getElementById('hud-root') as HTMLElement;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.scene = new THREE.Scene();

    // Shared floating-origin root for Solar System, Station, Shuttles, and Orbit Lines
    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'floating_origin_world_root';
    this.scene.add(this.worldRoot);

    this.camera = new THREE.PerspectiveCamera(
      48,
      window.innerWidth / window.innerHeight,
      0.002,
      3500
    );
    this.camera.position.set(0.32, 0.14, 0.34);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 0.015;
    this.controls.maxDistance = 850;
    this.shipController = new ShipController(canvas);

    const envMap = this.buildSpaceEnvironmentMap();
    this.scene.environment = envMap;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.36,
      0.45,
      0.92
    );
    this.composer.addPass(this.bloomPass);

    this.outlinePass = new OutlinePass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      this.scene,
      this.camera
    );
    this.outlinePass.edgeStrength = 2.8;
    this.outlinePass.edgeGlow = 0.35;
    this.outlinePass.edgeThickness = 1.3;
    this.outlinePass.visibleEdgeColor.set('#ffffff');
    this.outlinePass.hiddenEdgeColor.set('#2997ff');
    this.composer.addPass(this.outlinePass);

    this.composer.addPass(new OutputPass());

    this.engine = new OrbitalEngine();
    this.endlessManager = new EndlessManager(150);

    this.solarSystem = new SolarSystemScene(this.engine);
    this.worldRoot.add(this.solarSystem.group);

    this.spaceStation = new OrbitalSpaceStation(this.engine, envMap);
    this.worldRoot.add(this.spaceStation.group);
    this.worldRoot.add(this.spaceStation.leoOrbitLine);

    this.shuttleFleet = new ShuttleFleetManager(this.engine, this.spaceStation, envMap);
    this.worldRoot.add(this.shuttleFleet.group);

    this.hud = new MissionHUD(hudRoot, this.engine, this.shuttleFleet, {
      onTimeWarpChange: (warp) => {
        this.timeWarp = warp;
      },
      onCameraModeChange: (mode) => {
        this.inspectedBodyId = null;
        this.inspectMaintenanceBayC = false;
        this.hud.hidePlanetInspectionCard();
        this.cameraMode = mode;
      },
      onJumpToBody: (id) => {
        this.focusPlanet(id);
      },
      onSelectShuttle: (id) => {
        this.shuttleFleet.activeShuttleId = id;
        this.shuttleFleet.setTargetBody(this.shuttleFleet.targetBodyId);
      },
      onLaunchShuttle: (id) => {
        if (this.shuttleFleet.launchShuttle(id)) {
          this.inspectedBodyId = null;
          this.inspectMaintenanceBayC = false;
          this.hud.hidePlanetInspectionCard();
          this.cameraMode = 'shuttle_chase';
          this.hud.setActiveCameraMode('shuttle_chase');
        }
      },
      onInspectMaintenanceShuttle: () => {
        this.inspectedBodyId = null;
        this.hud.hidePlanetInspectionCard();
        this.inspectMaintenanceBayC = true;
        this.cameraMode = 'station_hangar';
        this.hud.setActiveCameraMode('station_hangar');
      },
      onSetSASMode: (mode) => {
        this.shuttleFleet.getActiveShuttle().sasMode = mode;
      },
      onSetTargetBody: (id) => {
        this.shuttleFleet.setTargetBody(id);
      },
      onToggleAutoTransfer: () => {
        const plan = this.shuttleFleet.transferPlan;
        if (plan && plan.status !== 'IDLE' && plan.status !== 'COMPLETE') {
          this.shuttleFleet.cancelAutoTransfer();
        } else {
          this.shuttleFleet.engageAutoTransfer();
          this.cameraMode = 'shuttle_chase';
          this.hud.setActiveCameraMode('shuttle_chase');
        }
      },
      onToggleOrbitLines: (visible) => {
        this.solarSystem.setOrbitLinesVisible(visible);
        this.spaceStation.leoOrbitLine.visible = visible;
      },
      onBloomStrengthChange: (strength) => {
        this.bloomPass.strength = strength;
      },
      onTogglePause: () => {
        this.paused = !this.paused;
      },
      onClosePlanetInspect: () => {
        this.inspectedBodyId = null;
        this.cameraMode = this.previousCameraMode;
        this.hud.setActiveCameraMode(this.cameraMode);
      }
    });

    this.bindInputListeners(canvas);
    this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    await this.shuttleFleet.initializeFleet();
    this.hud.renderFleetCards();

    this.spaceStation.update(0.016, 0);
    this.shuttleFleet.syncDockedShuttlesToStation();

    // Recenter floating origin directly on the Space Station at startup
    const stWorldPos = this.spaceStation.group.position;
    this.endlessManager.recenterOn(stWorldPos, [this.worldRoot], this.camera, this.controls);

    const stScenePos = this.endlessManager.toScenePosition(stWorldPos, this.tmpSceneTarget);
    this.controls.target.copy(stScenePos);
    this.camera.position.copy(stScenePos).add(new THREE.Vector3(0.32, 0.14, 0.34));
    this.controls.update();

    this.animate(performance.now());
  }

  private buildSpaceEnvironmentMap(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#060b16');

    const sunLobe = new THREE.Mesh(
      new THREE.SphereGeometry(4, 16, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1cc').multiplyScalar(2.6) })
    );
    sunLobe.position.set(40, 12, 20);
    envScene.add(sunLobe);

    const earthBounce = new THREE.Mesh(
      new THREE.SphereGeometry(28, 24, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#2563eb').multiplyScalar(1.0) })
    );
    earthBounce.position.set(0, -42, 0);
    envScene.add(earthBounce);

    const renderTarget = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return renderTarget.texture;
  }

  private bindInputListeners(canvas: HTMLCanvasElement): void {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
      this.outlinePass.setSize(w, h);
    });

    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'SELECT') return;
      const code = e.code;

      const active = this.shuttleFleet.getActiveShuttle();
      if (!active || !active.operational) return;

      // 1. Pressing W / Up / Shift while docked automatically launches the shuttle
      if (
        active.docked &&
        (code === 'KeyW' || code === 'ArrowUp' || code === 'ShiftLeft' || code === 'ShiftRight')
      ) {
        this.shuttleFleet.launchShuttle(active.id);
        this.cameraMode = 'shuttle_chase';
        this.hud.setActiveCameraMode('shuttle_chase');
      }

      // 2. Pressing T locks onto whichever planet, moon, or station is closest to screen center
      if (code === 'KeyT' && !e.repeat) {
        const stScene = this.endlessManager.toScenePosition(
          this.spaceStation.group.position,
          new THREE.Vector3()
        );
        const locked = this.shipController.lockClosestToCrosshair(
          this.camera,
          this.engine,
          stScene,
          (w, out) => this.endlessManager.toScenePosition(w, out)
        );
        if (locked && locked !== 'station') {
          this.shuttleFleet.setTargetBody(locked);
        }
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
      this.pointerScreen = { x: e.clientX, y: e.clientY };
    });

    canvas.addEventListener('auxclick', (e) => {
      if (e.button !== 1) return; // 1 = Middle mouse button
      e.preventDefault();
      const stScene = this.endlessManager.toScenePosition(
        this.spaceStation.group.position,
        new THREE.Vector3()
      );
      const locked = this.shipController.lockClosestToCrosshair(
        this.camera,
        this.engine,
        stScene,
        (w, out) => this.endlessManager.toScenePosition(w, out)
      );
      if (locked && locked !== 'station') {
        this.shuttleFleet.setTargetBody(locked);
      }
    });

    canvas.addEventListener('click', () => {
      // If hovering a planet while mouse is unlocked, inspect that planet
      if (this.hoveredBodyId && !this.shipController.isPointerLocked) {
        this.focusPlanet(this.hoveredBodyId);
        return;
      }

      // Otherwise, if you're flying a shuttle, clicking the canvas locks the mouse for steering
      const active = this.shuttleFleet.getActiveShuttle();
      if (
        !active.docked &&
        (this.cameraMode === 'shuttle_chase' || this.cameraMode === 'shuttle_cockpit') &&
        !this.shipController.isPointerLocked
      ) {
        this.shipController.requestPointerLock();
      }
    });
  }

  private focusPlanet(id: CelestialId): void {
    if (this.cameraMode !== 'planet_inspect') {
      this.previousCameraMode = this.cameraMode;
    }
    this.inspectedBodyId = id;
    this.inspectMaintenanceBayC = false;
    this.cameraMode = 'planet_inspect';
    this.hud.setActiveCameraMode('planet_inspect');

    const bodyState = this.engine.bodies.get(id);
    if (bodyState) {
      this.hud.showPlanetInspectionCard(bodyState.config);
    }
  }

  private getCurrentFocusWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    if (this.cameraMode === 'planet_inspect' && this.inspectedBodyId) {
      const body = this.engine.bodies.get(this.inspectedBodyId);
      if (body) return out.copy(body.visualPosition);
    }
    if (this.cameraMode === 'shuttle_chase' || this.cameraMode === 'shuttle_cockpit') {
      const activeObj = this.shuttleFleet.getShuttleObject(this.shuttleFleet.activeShuttleId);
      if (activeObj) return out.copy(activeObj.position);
    }
    if (this.cameraMode === 'solar_overview') {
      return out.set(0, 0, 0);
    }
    return out.copy(this.spaceStation.group.position);
  }

  private updateHoverOutline(): void {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const pickables = this.solarSystem.getPickableMeshes();
    const hits = this.raycaster.intersectObjects(pickables, false);

    if (hits.length > 0) {
      const bodyId = this.solarSystem.getBodyIdFromObject(hits[0].object);
      if (bodyId) {
        this.hoveredBodyId = bodyId;
        const node = this.solarSystem.bodyNodes.get(bodyId)!;
        this.outlinePass.selectedObjects = [node.mesh];
        this.hud.setHoverLabel(
          node.config.name,
          this.pointerScreen.x,
          this.pointerScreen.y
        );
        document.body.style.cursor = 'pointer';
        return;
      }
    }

    this.hoveredBodyId = null;
    this.outlinePass.selectedObjects = [];
    this.hud.setHoverLabel(null);
    document.body.style.cursor = 'default';
  }

  private updateCameraRig(dtVisualSec: number): void {
    const lerpAlpha = 1 - Math.exp(-dtVisualSec * 7.0);

    if (this.cameraMode === 'planet_inspect' && this.inspectedBodyId) {
      const body = this.engine.bodies.get(this.inspectedBodyId);
      if (body) {
        const bodyScenePos = this.endlessManager.toScenePosition(
          body.visualPosition,
          this.tmpSceneTarget
        );
        const delta = bodyScenePos.clone().sub(this.controls.target);
        this.controls.target.add(delta);
        this.camera.position.add(delta);

        const desiredDist = Math.max(body.config.visualRadius * 3.4, 0.45);
        const offset = this.camera.position.clone().sub(this.controls.target);
        const currentDist = offset.length();
        if (currentDist > 0.001) {
          offset.normalize().multiplyScalar(THREE.MathUtils.lerp(currentDist, desiredDist, lerpAlpha));
          this.camera.position.copy(this.controls.target).add(offset);
        }
      }
    } else if (this.cameraMode === 'station_hangar') {
      if (this.inspectMaintenanceBayC) {
        const shuttleCObj = this.shuttleFleet.getShuttleObject('shuttle_c');
        if (shuttleCObj) {
          const cPos = new THREE.Vector3();
          shuttleCObj.getWorldPosition(cPos);
          const delta = cPos.clone().sub(this.controls.target);
          this.controls.target.add(delta);
          this.camera.position.add(delta);

          const offset = this.camera.position.clone().sub(this.controls.target);
          if (offset.length() > 0.28) {
            offset.normalize().multiplyScalar(THREE.MathUtils.lerp(offset.length(), 0.22, lerpAlpha));
            this.camera.position.copy(this.controls.target).add(offset);
          }
        }
      } else {
        const stScenePos = this.endlessManager.toScenePosition(
          this.spaceStation.group.position,
          this.tmpSceneTarget
        );
        const delta = stScenePos.clone().sub(this.controls.target);
        this.controls.target.add(delta);
        this.camera.position.add(delta);
      }
    } else if (this.cameraMode === 'eva_astronaut') {
      const astroPos = this.spaceStation.getAstronautWorldPosition();
      const delta = astroPos.clone().sub(this.controls.target);
      this.controls.target.add(delta);
      this.camera.position.add(delta);

      const offset = this.camera.position.clone().sub(this.controls.target);
      if (offset.length() > 0.14) {
        offset.normalize().multiplyScalar(THREE.MathUtils.lerp(offset.length(), 0.085, lerpAlpha));
        this.camera.position.copy(this.controls.target).add(offset);
      }
    } else if (this.cameraMode === 'shuttle_chase') {
      const activeObj = this.shuttleFleet.getShuttleObject(this.shuttleFleet.activeShuttleId);
      if (activeObj) {
        const sScenePos = this.endlessManager.toScenePosition(
          activeObj.position,
          this.tmpSceneTarget
        );

        if (this.shipController.isPointerLocked) {
          // Pointer-Locked Flight: disable OrbitControls and use a smooth spring-lag chase cam
          this.controls.enabled = false;
          const backOffset = new THREE.Vector3(
            -this.shipController.chaseLag.x * 0.14,
            0.065 + this.shipController.chaseLag.y * 0.1,
            -0.24
          ).applyQuaternion(activeObj.quaternion);

          const desiredCamPos = sScenePos.clone().add(backOffset);
          this.camera.position.lerp(desiredCamPos, Math.min(1, dtVisualSec * 10));
          this.controls.target.lerp(sScenePos, Math.min(1, dtVisualSec * 14));

          const shipUp = new THREE.Vector3(0, 1, 0).applyQuaternion(activeObj.quaternion);
          this.camera.up.lerp(shipUp, Math.min(1, dtVisualSec * 6)).normalize();
          this.camera.lookAt(this.controls.target);
        } else {
          // Mouse Unlocked: re-enable OrbitControls so you can freely orbit around the shuttle
          this.controls.enabled = true;
          const delta = sScenePos.clone().sub(this.controls.target);
          this.controls.target.add(delta);
          this.camera.position.add(delta);

          const offset = this.camera.position.clone().sub(this.controls.target);
          if (offset.length() > 0.45) {
            offset.normalize().multiplyScalar(THREE.MathUtils.lerp(offset.length(), 0.28, lerpAlpha));
            this.camera.position.copy(this.controls.target).add(offset);
          }
        }

        const shake = this.shuttleFleet.getCameraShakeIntensity();
        if (shake > 0) {
          this.camera.position.x += (Math.random() - 0.5) * shake;
          this.camera.position.y += (Math.random() - 0.5) * shake;
          this.camera.position.z += (Math.random() - 0.5) * shake;
        }
      }
    } else if (this.cameraMode === 'shuttle_cockpit') {
      const activeObj = this.shuttleFleet.getShuttleObject(this.shuttleFleet.activeShuttleId);
      if (activeObj) {
        activeObj.updateWorldMatrix(true, false);
        const cockpitEye = new THREE.Vector3(0, 0.014, 0.018).applyMatrix4(activeObj.matrixWorld);
        const lookAhead = new THREE.Vector3(0, 0.008, 1.5).applyMatrix4(activeObj.matrixWorld);
        const upVec = new THREE.Vector3(0, 1, 0).applyQuaternion(activeObj.quaternion);

        this.camera.position.copy(cockpitEye);
        this.camera.up.copy(upVec);
        this.controls.target.copy(lookAhead);
      }
    }

    if (this.cameraMode !== 'shuttle_cockpit') {
      if (this.controls.enabled) {
        this.camera.up.set(0, 1, 0);
        this.controls.update();
      }
    } else {
      this.camera.lookAt(this.controls.target);
    }
  }

  private animate = (nowMs: number): void => {
    requestAnimationFrame(this.animate);

    const dtVisualSec = Math.min(0.05, (nowMs - this.lastFrameMs) * 0.001);
    this.lastFrameMs = nowMs;

    const dtSimSec = this.paused ? 0 : dtVisualSec * this.timeWarp;

    if (dtSimSec > 0) {
      this.engine.updateCelestialBodies(this.engine.simTimeSec + dtSimSec);
    }

    this.solarSystem.update(dtVisualSec);
    this.spaceStation.update(dtVisualSec, this.engine.simTimeSec);

    // 1. Check if Autopilot is currently flying the shuttle
    const active = this.shuttleFleet.getActiveShuttle();
    const apRunning =
      this.shuttleFleet.transferPlan !== null &&
      this.shuttleFleet.transferPlan.status !== 'IDLE' &&
      this.shuttleFleet.transferPlan.status !== 'COMPLETE';

    // 2. Compute 6-DOF thrusters, mouse steering, Shift boost, Match Velocity (M/C), and Gravity Align (G)
    const flight = this.shipController.computeFlightFrame(
      active,
      dtVisualSec,
      this.engine,
      apRunning
    );

    // 3. Pass the computed torque, 6-DOF acceleration, and plume throttle to the shuttle fleet
    this.shuttleFleet.stepAndRender(
      dtSimSec,
      dtVisualSec,
      flight.torqueInput,
      flight.extraAccelKmS2,
      flight.visualThrottle
    );

    // 4. Recenter Floating Origin if we drifted > 150 units from (0,0,0)
    this.getCurrentFocusWorldPosition(this.tmpFocusWorld);
    this.endlessManager.update(this.tmpFocusWorld, [this.worldRoot], this.camera, this.controls);

    // 5. Update camera rig; only raycast hover outlines when mouse is unlocked
    this.updateCameraRig(dtVisualSec);
    if (!this.shipController.isPointerLocked) {
      this.updateHoverOutline();
    }

    // 6. Feed live target name, distance, and relative speed (m/s) to the Lock-On Reticle
    const stScenePos = this.endlessManager.toScenePosition(
      this.spaceStation.group.position,
      new THREE.Vector3()
    );
    const lockInfo = this.shipController.getLockTargetInfo(
      active,
      this.engine,
      stScenePos,
      (w, out) => this.endlessManager.toScenePosition(w, out)
    );
    this.hud.setLockTarget(lockInfo);

    const shuttleCObj = this.shuttleFleet.getShuttleObject('shuttle_c');
    const shuttleCPos = new THREE.Vector3();
    if (shuttleCObj) {
      shuttleCObj.getWorldPosition(shuttleCPos);
    } else {
      this.spaceStation.group.getWorldPosition(shuttleCPos);
    }
    const astroPos = this.spaceStation.getAstronautWorldPosition();
    this.hud.update(this.camera, shuttleCPos, astroPos);

    this.fleetRefreshAccum += dtVisualSec;
    if (this.fleetRefreshAccum >= 0.75) {
      this.fleetRefreshAccum = 0;
      this.hud.renderFleetCards();
    }

    this.composer.render();
  };
}

window.addEventListener('DOMContentLoaded', () => {
  new OrbitalSpaceflightSimulator();
});