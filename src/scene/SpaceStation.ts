import * as THREE from 'three';
import { OrbitalEngine } from '../physics/OrbitalEngine';
import { loadNormalizedAstronaut } from '../utils/modelLoader';

export interface DockingBayMount {
  id: 'BAY_A' | 'BAY_B' | 'BAY_C';
  anchor: THREE.Object3D;
  beaconLight: THREE.PointLight;
  beaconMesh: THREE.Mesh;
  umbilicalArms: THREE.Object3D[];
}

export class OrbitalSpaceStation {
  public readonly group = new THREE.Group();
  public readonly bays = new Map<'BAY_A' | 'BAY_B' | 'BAY_C', DockingBayMount>();
  public readonly leoOrbitLine: THREE.Line;

  private solarGimbalPort!: THREE.Group;
  private solarGimbalStarboard!: THREE.Group;
  private navStrobes: Array<{ mesh: THREE.Mesh; light?: THREE.PointLight; phase: number }> = [];
  private hazardBeacons: THREE.Mesh[] = [];
  private roboticArm1!: THREE.Group;
  private roboticArm2!: THREE.Group;

  // Welding spark particle system in Maintenance Bay C
  private sparkPoints!: THREE.Points;
  private sparkPositions!: Float32Array;
  private sparkVelocities!: Float32Array;
  private sparkAges!: Float32Array;
  private readonly sparkCount = 90;

  // EVA Astronaut (cat_astronaut.glb) tethered outside Cupola / Maintenance Bay C
  private astronautAnchor = new THREE.Group();
  private astronautModel: THREE.Group | null = null;
  private tetherLine!: THREE.Line;
  private elapsedSec = 0;

  constructor(
    private readonly engine: OrbitalEngine,
    private readonly envMap: THREE.Texture | null
  ) {
    this.group.name = 'orbital_space_station';

    this.buildCoreModulesAndTruss();
    this.buildSolarAndRadiatorWings();
    this.buildDockingAndMaintenanceBays();
    this.buildWeldingSparkSystem();
    this.buildNavigationStrobes();

    this.leoOrbitLine = this.createStationOrbitRing();
    this.initAstronautEVA();
  }

  private buildCoreModulesAndTruss(): void {
    const hullWhiteMat = new THREE.MeshPhysicalMaterial({
      color: '#eef2f6',
      metalness: 0.25,
      roughness: 0.36,
      clearcoat: 0.2,
      envMap: this.envMap,
      envMapIntensity: 1.2
    });

    const metallicTrussMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      metalness: 0.85,
      roughness: 0.28,
      envMap: this.envMap,
      envMapIntensity: 1.4
    });

    const goldFoilMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      metalness: 0.92,
      roughness: 0.22,
      envMap: this.envMap,
      envMapIntensity: 1.6
    });

    // Main Integrated Truss Structure (ITS) spanning X axis (-0.32 .. +0.32 units)
    const trussSpan = 0.64;
    const trussCore = new THREE.Mesh(
      new THREE.BoxGeometry(trussSpan, 0.022, 0.022),
      metallicTrussMat
    );
    trussCore.castShadow = true;
    trussCore.receiveShadow = true;
    this.group.add(trussCore);

    // Cross-braced truss ribs along span
    const ribGeom = new THREE.BoxGeometry(0.006, 0.032, 0.032);
    for (let i = -8; i <= 8; i++) {
      const rib = new THREE.Mesh(ribGeom, metallicTrussMat);
      rib.position.x = (i / 8) * (trussSpan * 0.48);
      this.group.add(rib);
    }

    // Pressurized Habitation & Laboratory Modules along Z axis (+Z = velocity/forward)
    const labModule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.24, 24),
      hullWhiteMat
    );
    labModule.rotation.x = Math.PI / 2;
    labModule.position.set(0, -0.015, 0.03);
    labModule.castShadow = true;
    labModule.receiveShadow = true;
    this.group.add(labModule);

    // Forward Node 2 (Harmony) Docking Hub
    const forwardNode = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.09, 20),
      hullWhiteMat
    );
    forwardNode.rotation.x = Math.PI / 2;
    forwardNode.position.set(0, -0.015, 0.18);
    this.group.add(forwardNode);

    // Cross-docking pressurized tunnel for Launch Bays A & B (+X and -X)
    const crossTunnel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.24, 18),
      hullWhiteMat
    );
    crossTunnel.rotation.z = Math.PI / 2;
    crossTunnel.position.set(0, -0.015, 0.18);
    this.group.add(crossTunnel);

    // Aft Service Module (Zvezda) with MLI Gold Foil insulation collar
    const aftModule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.021, 0.18, 20),
      hullWhiteMat
    );
    aftModule.rotation.x = Math.PI / 2;
    aftModule.position.set(0, -0.015, -0.16);
    this.group.add(aftModule);

    const goldRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.027, 0.04, 20),
      goldFoilMat
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.set(0, -0.015, -0.11);
    this.group.add(goldRing);

    // Cupola Observation Dome (nadir -Y side, facing Earth with warm interior glow)
    const cupolaBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.014, 16),
      metallicTrussMat
    );
    cupolaBase.position.set(0, -0.044, 0.06);
    this.group.add(cupolaBase);

    const cupolaDome = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.017,
        20,
        14,
        0,
        Math.PI * 2,
        Math.PI * 0.5,
        Math.PI * 0.5
      ),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fbbf24',
        emissiveIntensity: 1.4,
        roughness: 0.15,
        metalness: 0.2
      })
    );
    cupolaDome.position.set(0, -0.048, 0.06);
    this.group.add(cupolaDome);

    const cupolaLight = new THREE.PointLight('#fde68a', 0.35, 0.35);
    cupolaLight.position.set(0, -0.062, 0.06);
    this.group.add(cupolaLight);
  }

  private buildSolarAndRadiatorWings(): void {
    // Double-sided photovoltaic solar array wing texture
    const solarCanvas = document.createElement('canvas');
    solarCanvas.width = 256;
    solarCanvas.height = 512;
    const ctx = solarCanvas.getContext('2d')!;
    ctx.fillStyle = '#172554';
    ctx.fillRect(0, 0, 256, 512);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    const solarTex = new THREE.CanvasTexture(solarCanvas);
    solarTex.colorSpace = THREE.SRGBColorSpace;

    const solarMat = new THREE.MeshStandardMaterial({
      map: solarTex,
      color: '#93c5fd',
      emissive: '#1e3a8a',
      emissiveIntensity: 0.28,
      metalness: 0.65,
      roughness: 0.24,
      side: THREE.DoubleSide,
      envMap: this.envMap,
      envMapIntensity: 1.5
    });

    const buildWingPair = (xPos: number): THREE.Group => {
      const gimbal = new THREE.Group();
      gimbal.position.set(xPos, 0, 0);

      const wingGeom = new THREE.PlaneGeometry(0.065, 0.34);
      const upperBlanket = new THREE.Mesh(wingGeom, solarMat);
      upperBlanket.position.set(0, 0.19, 0);
      upperBlanket.castShadow = true;
      upperBlanket.receiveShadow = true;
      gimbal.add(upperBlanket);

      const lowerBlanket = new THREE.Mesh(wingGeom, solarMat);
      lowerBlanket.position.set(0, -0.19, 0);
      lowerBlanket.castShadow = true;
      lowerBlanket.receiveShadow = true;
      gimbal.add(lowerBlanket);

      return gimbal;
    };

    this.solarGimbalStarboard = buildWingPair(0.25);
    this.solarGimbalPort = buildWingPair(-0.25);
    this.group.add(this.solarGimbalStarboard);
    this.group.add(this.solarGimbalPort);

    // Thermal Radiator Panels (white accordion heat-rejection panels aft of truss)
    const radiatorMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.4,
      metalness: 0.2,
      side: THREE.DoubleSide,
      envMap: this.envMap
    });
    const radGeom = new THREE.PlaneGeometry(0.048, 0.16);
    for (const xOff of [-0.11, 0.11]) {
      const rad = new THREE.Mesh(radGeom, radiatorMat);
      rad.rotation.x = Math.PI / 2;
      rad.position.set(xOff, 0.015, -0.09);
      this.group.add(rad);
    }
  }

  private buildDockingAndMaintenanceBays(): void {
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.8,
      roughness: 0.3,
      envMap: this.envMap
    });

    const armMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      metalness: 0.88,
      roughness: 0.25
    });

    // Helper for Operational Launch Bays A & B
    const createLaunchBay = (
      id: 'BAY_A' | 'BAY_B',
      xOffset: number
    ): DockingBayMount => {
      const bayGroup = new THREE.Group();
      bayGroup.position.set(xOffset, -0.015, 0.18);
      this.group.add(bayGroup);

      // Pressurized Docking Collar
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.016, 0.0035, 12, 24),
        collarMat
      );
      collar.position.z = 0.025;
      bayGroup.add(collar);

      // Retractable Umbilical / Capture Arms
      const umbilicalArms: THREE.Object3D[] = [];
      for (const side of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(side * 0.022, 0.012, 0.025);
        const armBar = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.042), armMat);
        armBar.position.z = 0.021;
        armPivot.add(armBar);
        bayGroup.add(armPivot);
        umbilicalArms.push(armPivot);
      }

      // Green "READY / GO FOR LAUNCH" Beacon
      const beaconMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.0045, 12, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#22c55e').multiplyScalar(2.4) })
      );
      beaconMesh.position.set(0, 0.026, 0.028);
      bayGroup.add(beaconMesh);

      const beaconLight = new THREE.PointLight('#22c55e', 0.45, 0.25);
      beaconLight.position.copy(beaconMesh.position);
      bayGroup.add(beaconLight);

      // Shuttle docking anchor (+Z forward aligned with station flight direction)
      const anchor = new THREE.Object3D();
      anchor.position.set(0, -0.004, 0.072);
      bayGroup.add(anchor);

      return { id, anchor, beaconLight, beaconMesh, umbilicalArms };
    };

    this.bays.set('BAY_A', createLaunchBay('BAY_A', 0.125));
    this.bays.set('BAY_B', createLaunchBay('BAY_B', -0.125));

    // Maintenance Bay C: Enclosed Open-Frame Orbital Drydock Gantry (Dorsal-Aft)
    const drydockGroup = new THREE.Group();
    drydockGroup.position.set(0, 0.058, -0.13);
    this.group.add(drydockGroup);

    const gantryMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      metalness: 0.85,
      roughness: 0.35,
      envMap: this.envMap
    });

    const hazardStripeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#b45309',
      emissiveIntensity: 0.35,
      roughness: 0.45
    });

    // Open-frame drydock cage beams (width 0.11, height 0.075, length 0.13)
    const w = 0.055;
    const h = 0.036;
    const l = 0.065;
    const beamThick = 0.0035;

    const longBeamGeom = new THREE.BoxGeometry(beamThick, beamThick, l * 2);
    for (const sx of [-w, w]) {
      for (const sy of [-h, h]) {
        const beam = new THREE.Mesh(longBeamGeom, gantryMat);
        beam.position.set(sx, sy, 0);
        drydockGroup.add(beam);
      }
    }

    const archVertGeom = new THREE.BoxGeometry(beamThick, h * 2, beamThick);
    const archHorizGeom = new THREE.BoxGeometry(w * 2, beamThick, beamThick);
    for (const sz of [-l, 0, l]) {
      for (const sx of [-w, w]) {
        const vBeam = new THREE.Mesh(archVertGeom, gantryMat);
        vBeam.position.set(sx, 0, sz);
        drydockGroup.add(vBeam);
      }
      const topBeam = new THREE.Mesh(archHorizGeom, hazardStripeMat);
      topBeam.position.set(0, h, sz);
      drydockGroup.add(topBeam);
    }

    // Articulated Robotic Service Arms inside Drydock Bay C
    this.roboticArm1 = new THREE.Group();
    this.roboticArm1.position.set(w, 0.015, 0.02);
    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.003, 0.003), collarMat);
    seg1.position.x = -0.019;
    this.roboticArm1.add(seg1);
    drydockGroup.add(this.roboticArm1);

    this.roboticArm2 = new THREE.Group();
    this.roboticArm2.position.set(-w, 0.012, -0.025);
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.003, 0.003), collarMat);
    seg2.position.x = 0.019;
    this.roboticArm2.add(seg2);
    drydockGroup.add(this.roboticArm2);

    // Amber / Orange Hazard Beacons on Drydock Corners
    const amberBeaconMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8c00').multiplyScalar(2.6)
    });
    for (const sx of [-w, w]) {
      for (const sz of [-l, l]) {
        const hb = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), amberBeaconMat);
        hb.position.set(sx, h + 0.004, sz);
        drydockGroup.add(hb);
        this.hazardBeacons.push(hb);
      }
    }

    const drydockLight = new THREE.PointLight('#ff9500', 0.65, 0.35);
    drydockLight.position.set(0, h * 0.6, 0);
    drydockGroup.add(drydockLight);

    const bayCAnchor = new THREE.Object3D();
    bayCAnchor.position.set(0, -0.005, 0);
    drydockGroup.add(bayCAnchor);

    this.bays.set('BAY_C', {
      id: 'BAY_C',
      anchor: bayCAnchor,
      beaconLight: drydockLight,
      beaconMesh: this.hazardBeacons[0],
      umbilicalArms: []
    });
  }

  private buildWeldingSparkSystem(): void {
    this.sparkPositions = new Float32Array(this.sparkCount * 3);
    this.sparkVelocities = new Float32Array(this.sparkCount * 3);
    this.sparkAges = new Float32Array(this.sparkCount);

    for (let i = 0; i < this.sparkCount; i++) {
      this.sparkAges[i] = Math.random() * 1.5;
      this.resetSpark(i);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));

    const mat = new THREE.PointsMaterial({
      color: '#ffbe3b',
      size: 2.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.sparkPoints = new THREE.Points(geom, mat);
    this.sparkPoints.name = 'drydock_welding_sparks';
    this.group.add(this.sparkPoints);
  }

  private resetSpark(idx: number): void {
    // Emit near robotic service arm tip inside Maintenance Bay C
    this.sparkPositions[idx * 3] = (Math.random() - 0.5) * 0.03;
    this.sparkPositions[idx * 3 + 1] = 0.055 + (Math.random() - 0.5) * 0.015;
    this.sparkPositions[idx * 3 + 2] = -0.13 + (Math.random() - 0.5) * 0.04;

    this.sparkVelocities[idx * 3] = (Math.random() - 0.5) * 0.08;
    this.sparkVelocities[idx * 3 + 1] = (Math.random() - 0.5) * 0.08;
    this.sparkVelocities[idx * 3 + 2] = (Math.random() - 0.5) * 0.08;
  }

  private buildNavigationStrobes(): void {
    const addStrobe = (pos: [number, number, number], colorHex: string, phase: number, withLight = false): void => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.0032, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.8) })
      );
      mesh.position.set(...pos);
      this.group.add(mesh);

      let light: THREE.PointLight | undefined;
      if (withLight) {
        light = new THREE.PointLight(colorHex, 0.3, 0.22);
        light.position.copy(mesh.position);
        this.group.add(light);
      }
      this.navStrobes.push({ mesh, light, phase });
    };

    // Port (Red), Starboard (Green), Forward & Aft (White) aviation strobes
    addStrobe([-0.32, 0, 0], '#ef4444', 0.0, true);
    addStrobe([0.32, 0, 0], '#22c55e', 0.3, true);
    addStrobe([0, 0.015, 0.23], '#ffffff', 0.6, false);
    addStrobe([0, -0.015, -0.25], '#ffffff', 0.9, false);
  }

  private async initAstronautEVA(): Promise<void> {
    // Place Cat Astronaut on EVA tether near Cupola & Starboard Truss
    this.astronautAnchor.position.set(0.048, -0.058, 0.075);
    this.group.add(this.astronautAnchor);

    const loaded = await loadNormalizedAstronaut(0.022, this.envMap);
    this.astronautModel = loaded.root;
    this.astronautModel.rotation.set(0.25, -0.65, 0.12);
    this.astronautAnchor.add(this.astronautModel);

    // Safety tether line from Cupola handrail to Astronaut waist harness
    const tetherGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.015, -0.045, 0.06),
      new THREE.Vector3(0.032, -0.055, 0.068),
      this.astronautAnchor.position.clone()
    ]);
    this.tetherLine = new THREE.Line(
      tetherGeom,
      new THREE.LineBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.7 })
    );
    this.group.add(this.tetherLine);
  }

  private createStationOrbitRing(): THREE.Line {
    const pts: THREE.Vector3[] = [];
    const earth = this.engine.bodies.get('earth')!;
    const aKm = earth.config.radiusKm + 408;
    const inc = THREE.MathUtils.degToRad(51.6);
    const lan = THREE.MathUtils.degToRad(42.0);
    const cosO = Math.cos(lan);
    const sinO = Math.sin(lan);
    const cosi = Math.cos(inc);
    const sini = Math.sin(inc);

    const scaleKneeKm = Math.max(50, earth.config.radiusKm * 0.22);
    const visualDist =
      earth.config.visualRadius * (1 + 0.58 * Math.log1p(408 / scaleKneeKm));

    for (let i = 0; i <= 160; i++) {
      const nu = (i / 160) * Math.PI * 2;
      const xOrb = aKm * Math.cos(nu);
      const yOrb = aKm * Math.sin(nu);

      const xEcl = cosO * xOrb - sinO * cosi * yOrb;
      const yEcl = sinO * xOrb + cosO * cosi * yOrb;
      const zEcl = sini * yOrb;

      const v = new THREE.Vector3(xEcl, zEcl, -yEcl).normalize().multiplyScalar(visualDist);
      pts.push(v);
    }

    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(
      geom,
      new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      })
    );
    line.name = 'station_leo_orbit_line';
    return line;
  }

  public retractBayArms(bayId: 'BAY_A' | 'BAY_B', progress01: number): void {
    const bay = this.bays.get(bayId);
    if (!bay) return;
    const angle = THREE.MathUtils.clamp(progress01, 0, 1) * 0.75;
    if (bay.umbilicalArms[0]) bay.umbilicalArms[0].rotation.y = -angle;
    if (bay.umbilicalArms[1]) bay.umbilicalArms[1].rotation.y = angle;
  }

  public getAstronautWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.astronautAnchor.updateWorldMatrix(true, false);
    return this.astronautAnchor.getWorldPosition(out);
  }

  public update(dtVisualSec: number, simTimeSec: number): void {
    this.elapsedSec += dtVisualSec;

    // 1. Position and orient station in LVLH frame around Earth
    const st = this.engine.getStationState(simTimeSec);
    this.group.position.copy(st.visualPosition);

    const earth = this.engine.bodies.get('earth')!;
    this.leoOrbitLine.position.copy(earth.visualPosition);

    // Build orthonormal LVLH basis (+Z = prograde velocity, +Y = radial zenith, +X = right/starboard)
    const zAxis = st.progradeDir.clone().normalize();
    const yAxis = st.radialOutDir.clone().normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    yAxis.crossVectors(zAxis, xAxis).normalize();

    const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    this.group.quaternion.setFromRotationMatrix(basis);

    // 2. Dynamic Solar Array Sun-Tracking
    const sunWorld = new THREE.Vector3(0, 0, 0);
    const localSun = this.group.worldToLocal(sunWorld.clone()).normalize();
    const sunPitch = Math.atan2(localSun.z, localSun.y);
    if (this.solarGimbalPort && this.solarGimbalStarboard) {
      this.solarGimbalPort.rotation.x = sunPitch;
      this.solarGimbalStarboard.rotation.x = sunPitch;
    }

    // 3. Articulated Robotic Service Arms & Rotating Amber Hazard Beacons in Bay C
    if (this.roboticArm1 && this.roboticArm2) {
      this.roboticArm1.rotation.y = Math.sin(this.elapsedSec * 0.9) * 0.38;
      this.roboticArm1.rotation.z = Math.cos(this.elapsedSec * 0.65) * 0.22;
      this.roboticArm2.rotation.y = Math.cos(this.elapsedSec * 0.8) * 0.35;
      this.roboticArm2.rotation.z = Math.sin(this.elapsedSec * 0.7) * 0.25;
    }

    const hazardPulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * 7.5);
    for (const hb of this.hazardBeacons) {
      hb.scale.setScalar(0.75 + hazardPulse * 0.5);
    }

    // 4. Intermittent Welding Spark Particle Bursts in Maintenance Bay C
    const burstActive = Math.sin(this.elapsedSec * 2.4) > -0.15;
    for (let i = 0; i < this.sparkCount; i++) {
      this.sparkAges[i] += dtVisualSec;
      if (this.sparkAges[i] > 0.65) {
        this.sparkAges[i] = 0;
        if (burstActive) {
          this.resetSpark(i);
        } else {
          this.sparkPositions[i * 3 + 1] = -999; // Hide between bursts
        }
      } else if (this.sparkPositions[i * 3 + 1] > -50) {
        this.sparkPositions[i * 3] += this.sparkVelocities[i * 3] * dtVisualSec;
        this.sparkPositions[i * 3 + 1] += this.sparkVelocities[i * 3 + 1] * dtVisualSec;
        this.sparkPositions[i * 3 + 2] += this.sparkVelocities[i * 3 + 2] * dtVisualSec;
      }
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;

    // 5. Blinking Aviation Navigation Strobes
    for (const strobe of this.navStrobes) {
      const cycle = (this.elapsedSec * 1.4 + strobe.phase) % 1.0;
      const on = cycle < 0.14;
      strobe.mesh.visible = on;
      if (strobe.light) {
        strobe.light.intensity = on ? 0.55 : 0.0;
      }
    }

    // 6. Gentle Microgravity EVA Float for Cat Astronaut
    if (this.astronautModel) {
      this.astronautModel.position.y = Math.sin(this.elapsedSec * 1.1) * 0.004;
      this.astronautModel.position.x = Math.cos(this.elapsedSec * 0.75) * 0.003;
      this.astronautModel.rotation.z = 0.12 + Math.sin(this.elapsedSec * 0.85) * 0.08;
    }
  }
}