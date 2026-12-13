import * as THREE from 'three';
import { OrbitalEngine } from '../physics/OrbitalEngine';
import {
  createAtmosphereMaterial,
  createEarthSurfaceMaterial,
  createEarthTextures
} from '../shaders/earthShader';
import { CelestialBodyConfig, CelestialId } from '../types/simulation';

export interface BodyVisualNodes {
  config: CelestialBodyConfig;
  rootGroup: THREE.Group;
  tiltGroup: THREE.Group;
  mesh: THREE.Mesh;
  cloudMesh?: THREE.Mesh;
  atmosphereMesh?: THREE.Mesh;
  ringMesh?: THREE.Mesh;
  orbitLine?: THREE.Line;
}

export class SolarSystemScene {
  public readonly group = new THREE.Group();
  public readonly bodyNodes = new Map<CelestialId, BodyVisualNodes>();
  public readonly sunLight: THREE.PointLight;
  public readonly ambientLight: THREE.AmbientLight;

  private readonly meshToBodyId = new Map<THREE.Object3D, CelestialId>();
  private earthSurfaceMaterial: THREE.ShaderMaterial | null = null;
  private earthCloudMesh: THREE.Mesh | null = null;
  private atmosphereMaterials: THREE.ShaderMaterial[] = [];

  private mainBeltMesh!: THREE.InstancedMesh;
  private kuiperBeltMesh!: THREE.InstancedMesh;
  private mainBeltData: Array<{
    radius: number;
    angle: number;
    speed: number;
    yOffset: number;
    scale: THREE.Vector3;
    rot: THREE.Euler;
    rotSpeed: THREE.Vector3;
  }> = [];
  private kuiperBeltData: Array<{
    radius: number;
    angle: number;
    speed: number;
    yOffset: number;
    scale: THREE.Vector3;
    rot: THREE.Euler;
    rotSpeed: THREE.Vector3;
  }> = [];

  private readonly dummyObj = new THREE.Object3D();
  private readonly sunPos = new THREE.Vector3(0, 0, 0);

  constructor(private readonly engine: OrbitalEngine) {
    this.group.name = 'solar_system_root';

    // Subtle deep-space ambient fill so night hemispheres & spacecraft silhouettes remain legible
    this.ambientLight = new THREE.AmbientLight('#1a243b', 0.42);
    this.group.add(this.ambientLight);

    // Central high-intensity solar PointLight casting soft shadows across planets, rings & moons
    this.sunLight = new THREE.PointLight('#fff4d8', 4.2, 0, 0.12);
    this.sunLight.position.set(0, 0, 0);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0004;
    this.group.add(this.sunLight);

    this.buildStarfieldAndMilkyWay();
    this.buildCelestialBodies();
    this.buildAsteroidBelts();
  }

  private buildStarfieldAndMilkyWay(): void {
    // 1. High-resolution procedural Milky Way + nebula backdrop dome
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 2048;
    skyCanvas.height = 1024;
    const ctx = skyCanvas.getContext('2d')!;

    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, skyCanvas.width, skyCanvas.height);

    // Galactic plane diagonal band
    ctx.save();
    ctx.translate(skyCanvas.width * 0.5, skyCanvas.height * 0.5);
    ctx.rotate(-0.42);

    const bandGrad = ctx.createLinearGradient(0, -180, 0, 180);
    bandGrad.addColorStop(0.0, 'rgba(10, 16, 32, 0)');
    bandGrad.addColorStop(0.28, 'rgba(34, 52, 92, 0.16)');
    bandGrad.addColorStop(0.46, 'rgba(128, 152, 204, 0.24)');
    bandGrad.addColorStop(0.5, 'rgba(210, 198, 178, 0.28)');
    bandGrad.addColorStop(0.54, 'rgba(116, 142, 196, 0.22)');
    bandGrad.addColorStop(0.72, 'rgba(28, 44, 80, 0.14)');
    bandGrad.addColorStop(1.0, 'rgba(10, 16, 32, 0)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(-1400, -180, 2800, 360);

    // Dust lanes & star clouds along galactic equator
    let seed = 1337;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 420; i++) {
      const gx = (rand() - 0.5) * 2400;
      const gy = (rand() - 0.5) * 140 * Math.exp(-Math.pow(rand() - 0.5, 2) * 3);
      const r = 14 + rand() * 55;
      const isDarkDust = rand() < 0.32;
      const radGrad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      if (isDarkDust) {
        radGrad.addColorStop(0, 'rgba(2, 4, 10, 0.35)');
        radGrad.addColorStop(1, 'rgba(2, 4, 10, 0)');
      } else {
        radGrad.addColorStop(0, 'rgba(185, 205, 245, 0.08)');
        radGrad.addColorStop(1, 'rgba(185, 205, 245, 0)');
      }
      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Background faint stars baked onto sky dome
    for (let i = 0; i < 6500; i++) {
      const x = rand() * skyCanvas.width;
      const y = rand() * skyCanvas.height;
      const size = rand() < 0.85 ? 0.8 : 1.4;
      const alpha = 0.25 + rand() * 0.75;
      ctx.fillStyle = `rgba(235, 242, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(x, y, size, size);
    }

    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 48, 32),
      new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      })
    );
    skyDome.name = 'milky_way_skybox';
    this.group.add(skyDome);

    // 2. Crisp 3D Starfield Points with B-V spectral colors
    const starCount = 5500;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const spectralPalette = [
      new THREE.Color('#cad8ff'), // B-type blue-white
      new THREE.Color('#f8f7ff'), // A-type white
      new THREE.Color('#fff4e8'), // F/G-type solar white-yellow
      new THREE.Color('#ffd2a1'), // K-type orange
      new THREE.Color('#ffcc6f')  // M-type warm amber
    ];

    for (let i = 0; i < starCount; i++) {
      const u = rand();
      const v = rand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const dist = 1250 + rand() * 450;

      positions[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = dist * Math.cos(phi);
      positions[i * 3 + 2] = dist * Math.sin(phi) * Math.sin(theta);

      const c = spectralPalette[Math.floor(rand() * spectralPalette.length)];
      const brightness = 0.55 + rand() * 0.45;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    const starGeom = new THREE.BufferGeometry();
    starGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.PointsMaterial({
      size: 2.1,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false
    });
    const starPoints = new THREE.Points(starGeom, starMat);
    starPoints.name = 'starfield_points';
    this.group.add(starPoints);
  }

  private buildCelestialBodies(): void {
    const earthTextures = createEarthTextures();

    for (const bodyState of this.engine.orderedBodies) {
      const cfg = bodyState.config;
      const rootGroup = new THREE.Group();
      rootGroup.name = `celestial_${cfg.id}`;

      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = THREE.MathUtils.degToRad(cfg.axialTiltDeg);
      rootGroup.add(tiltGroup);

      let mesh: THREE.Mesh;
      let cloudMesh: THREE.Mesh | undefined;
      let atmosphereMesh: THREE.Mesh | undefined;
      let ringMesh: THREE.Mesh | undefined;

      if (cfg.id === 'sun') {
        mesh = this.createSunMesh(cfg);
        tiltGroup.add(mesh);

        // Volumetric solar corona glow shell for UnrealBloomPass
        const coronaMat = createAtmosphereMaterial('#ffae34', 1.35, 2.4);
        atmosphereMesh = new THREE.Mesh(
          new THREE.SphereGeometry(cfg.visualRadius * 1.24, 48, 36),
          coronaMat
        );
        rootGroup.add(atmosphereMesh);
      } else if (cfg.id === 'earth') {
        this.earthSurfaceMaterial = createEarthSurfaceMaterial(earthTextures);
        mesh = new THREE.Mesh(
          new THREE.SphereGeometry(cfg.visualRadius, 64, 48),
          this.earthSurfaceMaterial
        );
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        tiltGroup.add(mesh);

        // Volumetric rotating cloud layer sphere
        const cloudMat = new THREE.MeshStandardMaterial({
          map: earthTextures.cloudMap,
          transparent: true,
          opacity: 0.86,
          depthWrite: false,
          roughness: 0.9
        });
        cloudMesh = new THREE.Mesh(
          new THREE.SphereGeometry(cfg.visualRadius * 1.015, 64, 48),
          cloudMat
        );
        this.earthCloudMesh = cloudMesh;
        tiltGroup.add(cloudMesh);

        // Rayleigh atmospheric Fresnel rim
        const atmoMat = createAtmosphereMaterial('#4da6ff', 0.95, 3.6);
        this.atmosphereMaterials.push(atmoMat);
        atmosphereMesh = new THREE.Mesh(
          new THREE.SphereGeometry(cfg.visualRadius * 1.045, 48, 36),
          atmoMat
        );
        tiltGroup.add(atmosphereMesh);
      } else {
        mesh = this.createPlanetOrMoonMesh(cfg);
        tiltGroup.add(mesh);

        if (cfg.atmosphereColor) {
          const atmoMat = createAtmosphereMaterial(
            cfg.atmosphereColor,
            cfg.atmosphereIntensity ?? 0.65,
            3.4
          );
          this.atmosphereMaterials.push(atmoMat);
          atmosphereMesh = new THREE.Mesh(
            new THREE.SphereGeometry(cfg.visualRadius * 1.042, 40, 32),
            atmoMat
          );
          tiltGroup.add(atmosphereMesh);
        }

        if (cfg.rings) {
          ringMesh = this.createPlanetaryRingMesh(cfg);
          tiltGroup.add(ringMesh);
        }
      }

      mesh.name = cfg.id;
      this.meshToBodyId.set(mesh, cfg.id);

      // Orbital path line around parent
      let orbitLine: THREE.Line | undefined;
      if (cfg.parentId !== null) {
        orbitLine = this.createOrbitLine(cfg);
        this.group.add(orbitLine);
      }

      this.group.add(rootGroup);
      this.bodyNodes.set(cfg.id, {
        config: cfg,
        rootGroup,
        tiltGroup,
        mesh,
        cloudMesh,
        atmosphereMesh,
        ringMesh,
        orbitLine
      });
    }
  }

  private createSunMesh(cfg: CelestialBodyConfig): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#ffbb33';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let s = 42;
    const rand = (): number => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    // Photosphere convection granules & sunspot active regions
    for (let i = 0; i < 1600; i++) {
      const x = rand() * canvas.width;
      const y = rand() * canvas.height;
      const r = 2 + rand() * 14;
      const hot = rand() > 0.25;
      ctx.fillStyle = hot ? 'rgba(255, 245, 190, 0.16)' : 'rgba(215, 78, 12, 0.18)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    // High emissive value triggers UnrealBloomPass solar corona
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color('#ffdf85').multiplyScalar(1.85)
    });

    return new THREE.Mesh(new THREE.SphereGeometry(cfg.visualRadius, 64, 48), mat);
  }

  private createPlanetOrMoonMesh(cfg: CelestialBodyConfig): THREE.Mesh {
    const { colorMap, bumpMap } = this.generateProceduralBodyMaps(cfg);
    let geom: THREE.BufferGeometry;

    if (cfg.irregularScale) {
      // Non-spherical tri-axial potato geometry for Phobos & Deimos
      geom = new THREE.IcosahedronGeometry(cfg.visualRadius, 3);
      const posAttr = geom.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      const [sx, sy, sz] = cfg.irregularScale;

      for (let i = 0; i < posAttr.count; i++) {
        v.fromBufferAttribute(posAttr, i);
        const dir = v.clone().normalize();
        const crater =
          1.0 +
          0.14 * Math.sin(dir.x * 5.0 + 0.8) * Math.cos(dir.y * 4.0) +
          0.09 * Math.sin(dir.z * 7.0 - 1.2) -
          0.12 * Math.exp(-Math.pow(dir.x - 0.65, 2) * 14); // Stickney-style crater
        v.set(dir.x * sx, dir.y * sy, dir.z * sz).multiplyScalar(cfg.visualRadius * crater);
        posAttr.setXYZ(i, v.x, v.y, v.z);
      }
      geom.computeVertexNormals();
    } else {
      const segs = cfg.type === 'planet' ? 56 : 32;
      geom = new THREE.SphereGeometry(cfg.visualRadius, segs, Math.floor(segs * 0.75));
    }

    const isGasGiant = ['jupiter', 'saturn', 'uranus', 'neptune'].includes(cfg.id);
    const mat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: isGasGiant ? 0.008 : cfg.visualRadius * 0.035,
      roughness: isGasGiant ? 0.72 : 0.86,
      metalness: 0.04
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private generateProceduralBodyMaps(cfg: CelestialBodyConfig): {
    colorMap: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  } {
    const w = 512;
    const h = 256;
    const cCanvas = document.createElement('canvas');
    cCanvas.width = w;
    cCanvas.height = h;
    const cCtx = cCanvas.getContext('2d')!;

    const bCanvas = document.createElement('canvas');
    bCanvas.width = w;
    bCanvas.height = h;
    const bCtx = bCanvas.getContext('2d')!;

    const primary = new THREE.Color(cfg.color);
    const secondary = new THREE.Color(cfg.secondaryColor);

    cCtx.fillStyle = `#${primary.getHexString()}`;
    cCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    let seed = cfg.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7);
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const isBanded = ['jupiter', 'saturn', 'uranus', 'neptune', 'venus'].includes(cfg.id);

    if (isBanded) {
      // Zonal atmospheric bands & eddies
      for (let y = 0; y < h; y++) {
        const lat = (y / h) * Math.PI;
        const band =
          Math.sin(lat * 14 + Math.sin(lat * 5) * 1.4) * 0.5 +
          Math.sin(lat * 29) * 0.25 +
          0.5;
        const mixColor = primary.clone().lerp(secondary, THREE.MathUtils.clamp(band, 0, 1));
        cCtx.fillStyle = `#${mixColor.getHexString()}`;
        cCtx.fillRect(0, y, w, 1);
      }

      // Great Red Spot on Jupiter / Great Dark Spot on Neptune
      if (cfg.id === 'jupiter' || cfg.id === 'neptune') {
        const spotX = w * 0.62;
        const spotY = h * 0.64;
        const grad = cCtx.createRadialGradient(spotX, spotY, 2, spotX, spotY, 24);
        grad.addColorStop(0, cfg.id === 'jupiter' ? '#b83b1d' : '#101f5c');
        grad.addColorStop(0.7, cfg.id === 'jupiter' ? '#d46942' : '#1e3a9e');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = grad;
        cCtx.beginPath();
        cCtx.ellipse(spotX, spotY, 24, 13, 0, 0, Math.PI * 2);
        cCtx.fill();
      }
    } else {
      // Terrestrial / icy terrain patches + impact craters
      for (let i = 0; i < 240; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 6 + rand() * 34;
        const grad = cCtx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(${Math.round(secondary.r * 255)}, ${Math.round(secondary.g * 255)}, ${Math.round(secondary.b * 255)}, 0.28)`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = grad;
        cCtx.beginPath();
        cCtx.arc(x, y, r, 0, Math.PI * 2);
        cCtx.fill();
      }

      // Craters for Mercury, Moon, Mars, Phobos, Deimos, Callisto, etc.
      const craterCount = ['mercury', 'moon', 'phobos', 'deimos', 'callisto'].includes(cfg.id)
        ? 180
        : 65;
      for (let i = 0; i < craterCount; i++) {
        const cx = rand() * w;
        const cy = rand() * h;
        const cr = 1.5 + rand() * 9.5;

        cCtx.strokeStyle = 'rgba(255,255,255,0.16)';
        cCtx.lineWidth = 1.1;
        cCtx.beginPath();
        cCtx.arc(cx, cy, cr, 0, Math.PI * 2);
        cCtx.stroke();

        cCtx.fillStyle = 'rgba(0,0,0,0.22)';
        cCtx.beginPath();
        cCtx.arc(cx + 0.6, cy + 0.6, cr * 0.82, 0, Math.PI * 2);
        cCtx.fill();

        bCtx.strokeStyle = 'rgba(235,235,235,0.55)';
        bCtx.lineWidth = 1.2;
        bCtx.beginPath();
        bCtx.arc(cx, cy, cr, 0, Math.PI * 2);
        bCtx.stroke();

        bCtx.fillStyle = 'rgba(40,40,40,0.55)';
        bCtx.beginPath();
        bCtx.arc(cx, cy, cr * 0.8, 0, Math.PI * 2);
        bCtx.fill();
      }

      // Polar ice caps on Mars
      if (cfg.id === 'mars') {
        cCtx.fillStyle = 'rgba(245, 248, 255, 0.85)';
        cCtx.fillRect(0, 0, w, 12);
        cCtx.fillRect(0, h - 10, w, 10);
      }
    }

    const colorMap = new THREE.CanvasTexture(cCanvas);
    colorMap.colorSpace = THREE.SRGBColorSpace;
    colorMap.wrapS = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;

    return { colorMap, bumpMap };
  }

  private createPlanetaryRingMesh(cfg: CelestialBodyConfig): THREE.Mesh {
    const rings = cfg.rings!;
    const innerR = cfg.visualRadius * rings.innerRadiusMult;
    const outerR = cfg.visualRadius * rings.outerRadiusMult;

    const ringGeom = new THREE.RingGeometry(innerR, outerR, 96, 4);
    // Remap UVs radially so u = 0 at inner edge, u = 1 at outer edge
    const pos = ringGeom.attributes.position as THREE.BufferAttribute;
    const uv = ringGeom.attributes.uv as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const r = v.length();
      const u = THREE.MathUtils.clamp((r - innerR) / (outerR - innerR), 0, 1);
      uv.setXY(i, u, 0.5);
    }
    ringGeom.rotateX(Math.PI / 2);

    // Radial ring texture with Cassini Division & fine ringlets
    const rCanvas = document.createElement('canvas');
    rCanvas.width = 512;
    rCanvas.height = 16;
    const rCtx = rCanvas.getContext('2d')!;

    const cIn = new THREE.Color(rings.colorInner);
    const cOut = new THREE.Color(rings.colorOuter);

    for (let x = 0; x < 512; x++) {
      const t = x / 511;
      const col = cIn.clone().lerp(cOut, t);
      let alpha = rings.opacity * (0.45 + 0.55 * Math.sin(t * Math.PI));
      // Fine ringlet harmonics
      alpha *= 0.78 + 0.22 * Math.sin(t * 130) * Math.cos(t * 47);

      // Cassini Division gap around t = 0.62..0.67
      if (t > 0.62 && t < 0.67) {
        alpha *= 0.06;
      }
      // Encke gap around t = 0.86..0.875
      if (t > 0.86 && t < 0.875) {
        alpha *= 0.12;
      }

      rCtx.fillStyle = `rgba(${Math.round(col.r * 255)}, ${Math.round(col.g * 255)}, ${Math.round(col.b * 255)}, ${alpha.toFixed(3)})`;
      rCtx.fillRect(x, 0, 1, 16);
    }

    const ringTex = new THREE.CanvasTexture(rCanvas);
    ringTex.colorSpace = THREE.SRGBColorSpace;

    const ringMat = new THREE.MeshStandardMaterial({
      map: ringTex,
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.05,
      depthWrite: false
    });

    const ringMesh = new THREE.Mesh(ringGeom, ringMat);
    ringMesh.receiveShadow = true;
    ringMesh.castShadow = true;
    return ringMesh;
  }

  private createOrbitLine(cfg: CelestialBodyConfig): THREE.Line {
    const segments = cfg.type === 'planet' || cfg.type === 'dwarf_planet' ? 180 : 96;
    const pts: THREE.Vector3[] = [];
    const inc = THREE.MathUtils.degToRad(cfg.inclinationDeg);
    const lan = THREE.MathUtils.degToRad(cfg.lanDeg);
    const argPe = THREE.MathUtils.degToRad(cfg.argPeriapsisDeg);
    const e = cfg.eccentricity;
    const a = cfg.visualOrbitRadius;

    const cosO = Math.cos(lan);
    const sinO = Math.sin(lan);
    const cosw = Math.cos(argPe);
    const sinw = Math.sin(argPe);
    const cosi = Math.cos(inc);
    const sini = Math.sin(inc);

    const px = cosO * cosw - sinO * sinw * cosi;
    const py = sinO * cosw + cosO * sinw * cosi;
    const pz = sinw * sini;

    const qx = -cosO * sinw - sinO * cosw * cosi;
    const qy = -sinO * sinw + cosO * cosw * cosi;
    const qz = cosw * sini;

    for (let i = 0; i <= segments; i++) {
      const E = (i / segments) * Math.PI * 2;
      const xOrb = a * (Math.cos(E) - e);
      const yOrb = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);

      const xEcl = px * xOrb + qx * yOrb;
      const yEcl = py * xOrb + qy * yOrb;
      const zEcl = pz * xOrb + qz * yOrb;

      pts.push(new THREE.Vector3(xEcl, zEcl, -yEcl));
    }

    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const isMoon = cfg.type === 'moon';
    const mat = new THREE.LineBasicMaterial({
      color: isMoon ? '#5b7290' : cfg.color,
      transparent: true,
      opacity: isMoon ? 0.24 : 0.34,
      depthWrite: false
    });

    const line = new THREE.Line(geom, mat);
    line.name = `orbit_${cfg.id}`;
    return line;
  }

  /**
   * Builds 1,000 instanced Main Belt asteroids (between Mars & Jupiter) and
   * 3,000 instanced Kuiper Belt objects (beyond Neptune) for 60 FPS rendering.
   */
  private buildAsteroidBelts(): void {
    const rockGeom = new THREE.DodecahedronGeometry(0.18, 0);
    // Perturb vertices slightly so instanced rocks look craggy & asymmetric
    const pos = rockGeom.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const factor = 0.8 + 0.35 * Math.sin(v.x * 13 + v.y * 7 + v.z * 11);
      v.multiplyScalar(factor);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    rockGeom.computeVertexNormals();

    const mainMat = new THREE.MeshStandardMaterial({
      color: '#8f8478',
      roughness: 0.92,
      metalness: 0.06
    });

    const kuiperMat = new THREE.MeshStandardMaterial({
      color: '#9db4cc',
      roughness: 0.84,
      metalness: 0.1
    });

    let seed = 90210;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Main Asteroid Belt: 1,000 instances (r = 102..123 units)
    const mainCount = 1000;
    this.mainBeltMesh = new THREE.InstancedMesh(rockGeom, mainMat, mainCount);
    this.mainBeltMesh.name = 'main_asteroid_belt';

    for (let i = 0; i < mainCount; i++) {
      const radius = 102 + rand() * 21;
      const angle = rand() * Math.PI * 2;
      const speed = 0.018 / Math.sqrt(radius / 100);
      const yOffset = (rand() - 0.5) * 4.6 * Math.sin(angle * 2 + rand());
      const baseScale = 0.45 + Math.pow(rand(), 2.2) * 1.45;
      this.mainBeltData.push({
        radius,
        angle,
        speed,
        yOffset,
        scale: new THREE.Vector3(
          baseScale * (0.8 + rand() * 0.5),
          baseScale * (0.7 + rand() * 0.4),
          baseScale * (0.8 + rand() * 0.5)
        ),
        rot: new THREE.Euler(rand() * 6.28, rand() * 6.28, rand() * 6.28),
        rotSpeed: new THREE.Vector3((rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.6)
      });
    }
    this.group.add(this.mainBeltMesh);

    // Kuiper Belt: 3,000 instances (r = 335..415 units)
    const kuiperCount = 3000;
    this.kuiperBeltMesh = new THREE.InstancedMesh(rockGeom, kuiperMat, kuiperCount);
    this.kuiperBeltMesh.name = 'kuiper_belt';

    for (let i = 0; i < kuiperCount; i++) {
      const radius = 335 + rand() * 80;
      const angle = rand() * Math.PI * 2;
      const speed = 0.005 / Math.sqrt(radius / 335);
      const inclination = (rand() - 0.5) * 18.0;
      const yOffset = Math.sin(angle + rand() * 3.14) * inclination;
      const baseScale = 0.6 + Math.pow(rand(), 2.4) * 1.9;
      this.kuiperBeltData.push({
        radius,
        angle,
        speed,
        yOffset,
        scale: new THREE.Vector3(
          baseScale * (0.8 + rand() * 0.5),
          baseScale * (0.7 + rand() * 0.4),
          baseScale * (0.8 + rand() * 0.5)
        ),
        rot: new THREE.Euler(rand() * 6.28, rand() * 6.28, rand() * 6.28),
        rotSpeed: new THREE.Vector3((rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4)
      });
    }
    this.group.add(this.kuiperBeltMesh);
  }

  public update(dtVisualSec: number): void {
    const earthNode = this.bodyNodes.get('earth');
    const earthPos = earthNode ? earthNode.rootGroup.position : new THREE.Vector3(62, 0, 0);

    // Update Earth custom GLSL shader sun vector & volumetric cloud rotation
    if (this.earthSurfaceMaterial) {
      const sunDir = this.sunPos.clone().sub(earthPos).normalize();
      this.earthSurfaceMaterial.uniforms.uSunDirection.value.copy(sunDir);
    }
    if (this.earthCloudMesh) {
      this.earthCloudMesh.rotation.y += dtVisualSec * 0.014;
    }

    // Update all celestial body transforms & parent-centered moon orbit lines
    for (const [id, node] of this.bodyNodes.entries()) {
      const state = this.engine.bodies.get(id)!;
      node.rootGroup.position.copy(state.visualPosition);
      node.mesh.rotation.y = state.rotationRad;

      if (node.atmosphereMesh && id !== 'sun') {
        const mat = node.atmosphereMesh.material as THREE.ShaderMaterial;
        if (mat.uniforms?.uSunDirection) {
          mat.uniforms.uSunDirection.value
            .copy(this.sunPos)
            .sub(state.visualPosition)
            .normalize();
        }
      }

      // Keep moon orbit lines centered on their moving host planet
      if (node.orbitLine && state.config.parentId && state.config.parentId !== 'sun') {
        const parentState = this.engine.bodies.get(state.config.parentId);
        if (parentState) {
          node.orbitLine.position.copy(parentState.visualPosition);
        }
      }
    }

    // Update Main Belt (1,000) & Kuiper Belt (3,000) instanced transforms
    for (let i = 0; i < this.mainBeltData.length; i++) {
      const a = this.mainBeltData[i];
      a.angle += a.speed * dtVisualSec;
      a.rot.x += a.rotSpeed.x * dtVisualSec;
      a.rot.y += a.rotSpeed.y * dtVisualSec;
      this.dummyObj.position.set(
        Math.cos(a.angle) * a.radius,
        a.yOffset,
        -Math.sin(a.angle) * a.radius
      );
      this.dummyObj.rotation.copy(a.rot);
      this.dummyObj.scale.copy(a.scale);
      this.dummyObj.updateMatrix();
      this.mainBeltMesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    this.mainBeltMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.kuiperBeltData.length; i++) {
      const k = this.kuiperBeltData[i];
      k.angle += k.speed * dtVisualSec;
      k.rot.x += k.rotSpeed.x * dtVisualSec;
      k.rot.y += k.rotSpeed.y * dtVisualSec;
      this.dummyObj.position.set(
        Math.cos(k.angle) * k.radius,
        k.yOffset,
        -Math.sin(k.angle) * k.radius
      );
      this.dummyObj.rotation.copy(k.rot);
      this.dummyObj.scale.copy(k.scale);
      this.dummyObj.updateMatrix();
      this.kuiperBeltMesh.setMatrixAt(i, this.dummyObj.matrix);
    }
    this.kuiperBeltMesh.instanceMatrix.needsUpdate = true;
  }

  public setOrbitLinesVisible(visible: boolean): void {
    for (const node of this.bodyNodes.values()) {
      if (node.orbitLine) {
        node.orbitLine.visible = visible;
      }
    }
  }

  public getPickableMeshes(): THREE.Object3D[] {
    const meshes: THREE.Object3D[] = [];
    for (const node of this.bodyNodes.values()) {
      meshes.push(node.mesh);
    }
    return meshes;
  }

  public getBodyIdFromObject(obj: THREE.Object3D | null): CelestialId | null {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      const id = this.meshToBodyId.get(curr);
      if (id) return id;
      curr = curr.parent;
    }
    return null;
  }
}