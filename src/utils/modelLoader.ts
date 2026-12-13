import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { ShuttleId } from '../types/simulation';

export interface LoadedShuttleAsset {
  root: THREE.Group;
  engineGlowMeshes: THREE.Mesh[];
  isFallback: boolean;
}

export interface LoadedAstronautAsset {
  root: THREE.Group;
  visorMesh: THREE.Mesh | null;
  isFallback: boolean;
}

/**
 * Configures a singleton GLTFLoader with DRACOLoader supporting
 * KHR_draco_mesh_compression and KHR_materials_specular.
 */
function createConfiguredGLTFLoader(): GLTFLoader {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/draco/');
  dracoLoader.preload();

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  return gltfLoader;
}

const sharedLoader = createConfiguredGLTFLoader();

/**
 * Loads a Space Shuttle .glb model (shuttle_a.glb, shuttle_b.glb, or shuttle_c.glb),
 * normalizes extreme bounding boxes (~9u, ~42u, ~1470u) to a uniform scene length,
 * centers geometric pivot at (0,0,0), aligns nose along +Z and dorsal fin along +Y,
 * upgrades flat grey Blender export materials with calibrated PBR + environment reflections,
 * and falls back cleanly to a detailed procedural Orbiter if the .glb is missing.
 */
export async function loadNormalizedShuttle(
  shuttleId: ShuttleId,
  targetLengthUnits: number,
  envMap: THREE.Texture | null
): Promise<LoadedShuttleAsset> {
  const url = `/models/${shuttleId}.glb`;

  try {
    const gltf = await sharedLoader.loadAsync(url);
    const rawScene = gltf.scene;

    // 1. Align raw mesh coordinate frame so Nose = +Z and Dorsal Fin = +Y
    // Based on raw Blender glTF bounds:
    // - shuttle_a (~42u): Z is longitudinal (41.9u), Y is vertical (14.2u) -> already +Z forward, +Y up
    // - shuttle_b (~9u): Y is longitudinal (8.92u), Z is height (3.42u) -> rotate X +90 deg
    // - shuttle_c (~1470u): X is longitudinal (1471u), Z is height (555u), Y is span (937u) -> rotate
    const rawBox = new THREE.Box3().setFromObject(rawScene);
    const rawSize = rawBox.getSize(new THREE.Vector3());

    const orientWrapper = new THREE.Group();
    orientWrapper.add(rawScene);

    if (shuttleId === 'shuttle_b' || (rawSize.y > rawSize.z * 1.4 && rawSize.y > rawSize.x)) {
      rawScene.rotation.x = Math.PI / 2;
    } else if (shuttleId === 'shuttle_c' || (rawSize.x > rawSize.z * 1.4 && rawSize.x > rawSize.y)) {
      rawScene.rotation.y = -Math.PI / 2;
      rawScene.rotation.x = -Math.PI / 2;
    }

    orientWrapper.updateMatrixWorld(true);

    // 2. Compute centered Box3 and uniform scale factor to match targetLengthUnits
    const alignedBox = new THREE.Box3().setFromObject(orientWrapper);
    const alignedSize = alignedBox.getSize(new THREE.Vector3());
    const alignedCenter = alignedBox.getCenter(new THREE.Vector3());
    const maxDim = Math.max(alignedSize.x, alignedSize.y, alignedSize.z, 0.001);
    const normScale = targetLengthUnits / maxDim;

    rawScene.position.sub(alignedCenter);
    orientWrapper.scale.setScalar(normScale);

    const root = new THREE.Group();
    root.name = `shuttle_root_${shuttleId}`;
    root.add(orientWrapper);

    // 3. Upgrade materials while preserving KHR_materials_specular & mesh hierarchy
    const engineGlowMeshes: THREE.Mesh[] = [];
    let meshIndex = 0;

    rawScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const matName = (mesh.material as THREE.Material)?.name?.toLowerCase() ?? '';
        const nodeName = mesh.name.toLowerCase();

        // Detect engine nozzles / boosters vs heat shield vs fuselage
        const isNozzle =
          matName.includes('booster') ||
          matName.includes('blinn3') ||
          matName.includes('blinn6') ||
          nodeName.includes('cylinder') ||
          nodeName.includes('group13');

        const isDarkTile =
          matName.includes('lambert4') ||
          matName.includes('lambert8') ||
          matName.includes('anisotropic') ||
          meshIndex % 5 === 2;

        if (isNozzle) {
          const nozzleMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color('#2c313a'),
            metalness: 0.85,
            roughness: 0.28,
            emissive: new THREE.Color('#ff5a14'),
            emissiveIntensity: 0.0,
            envMap,
            envMapIntensity: 1.4
          });
          mesh.material = nozzleMat;
          engineGlowMeshes.push(mesh);
        } else if (isDarkTile) {
          mesh.material = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#1e2229'),
            metalness: 0.12,
            roughness: 0.58,
            clearcoat: 0.15,
            envMap,
            envMapIntensity: 0.9
          });
        } else {
          mesh.material = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(shuttleId === 'shuttle_b' ? '#e8edf2' : '#f2f5f8'),
            metalness: 0.15,
            roughness: 0.34,
            clearcoat: 0.35,
            clearcoatRoughness: 0.25,
            specularIntensity: 1.0,
            envMap,
            envMapIntensity: 1.25
          });
        }
        meshIndex++;
      }
    });

    // Attach 3 rear SSME engine bells at -Z tail so volumetric exhaust plumes anchor cleanly
    const aftNozzles = buildAftEngineCluster(targetLengthUnits, envMap);
    root.add(aftNozzles.group);
    engineGlowMeshes.push(...aftNozzles.glowMeshes);

    return { root, engineGlowMeshes, isFallback: false };
  } catch (err) {
    console.warn(`[ModelLoader] Using procedural Orbiter fallback for ${url}:`, err);
    return buildProceduralShuttleFallback(shuttleId, targetLengthUnits, envMap);
  }
}

/**
 * Loads the uploaded `cat_astronaut.glb` model, normalizes its scale for EVA outside
 * the Space Station Cupola / Bay C, and enhances visor gold/reflective PBR properties.
 */
export async function loadNormalizedAstronaut(
  targetHeightUnits: number,
  envMap: THREE.Texture | null
): Promise<LoadedAstronautAsset> {
  const url = '/models/cat_astronaut.glb';

  try {
    const gltf = await sharedLoader.loadAsync(url);
    const rawScene = gltf.scene;

    const box = new THREE.Box3().setFromObject(rawScene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = targetHeightUnits / maxDim;

    rawScene.position.sub(center);
    const wrapper = new THREE.Group();
    wrapper.add(rawScene);
    wrapper.scale.setScalar(scale);

    let visorMesh: THREE.Mesh | null = null;

    rawScene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const matName = mat?.name?.toLowerCase() ?? '';

        if (matName.includes('glass')) {
          mesh.material = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#ffd078'),
            metalness: 0.85,
            roughness: 0.08,
            transmission: 0.45,
            transparent: true,
            opacity: 0.82,
            ior: 1.5,
            envMap,
            envMapIntensity: 1.8
          });
          visorMesh = mesh;
        } else if (matName.includes('white')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: new THREE.Color('#f4f7fb'),
            metalness: 0.08,
            roughness: 0.42,
            envMap,
            envMapIntensity: 1.1
          });
        } else if (matName.includes('light')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: new THREE.Color('#80e5ff'),
            emissive: new THREE.Color('#38bdf8'),
            emissiveIntensity: 0.65,
            roughness: 0.25
          });
        } else if (mat) {
          mat.envMap = envMap;
          mat.envMapIntensity = 1.0;
          mat.needsUpdate = true;
        }
      }
    });

    const root = new THREE.Group();
    root.name = 'eva_cat_astronaut';
    root.add(wrapper);

    // Add SAFER EVA jetpack & chest headlamp beacon
    const lamp = new THREE.PointLight('#bae6fd', 0.45, 1.2);
    lamp.position.set(0, targetHeightUnits * 0.15, targetHeightUnits * 0.35);
    root.add(lamp);

    return { root, visorMesh, isFallback: false };
  } catch (err) {
    console.warn(`[ModelLoader] Using procedural EVA Astronaut fallback for ${url}:`, err);
    return buildProceduralAstronautFallback(targetHeightUnits, envMap);
  }
}

function buildAftEngineCluster(
  lengthUnits: number,
  envMap: THREE.Texture | null
): { group: THREE.Group; glowMeshes: THREE.Mesh[] } {
  const group = new THREE.Group();
  const glowMeshes: THREE.Mesh[] = [];

  const bellMat = new THREE.MeshStandardMaterial({
    color: '#252932',
    metalness: 0.9,
    roughness: 0.24,
    emissive: '#ff4d00',
    emissiveIntensity: 0,
    envMap,
    envMapIntensity: 1.5
  });

  const offsets: Array<[number, number, number]> = [
    [0, lengthUnits * 0.045, -lengthUnits * 0.48],
    [-lengthUnits * 0.048, -lengthUnits * 0.025, -lengthUnits * 0.49],
    [lengthUnits * 0.048, -lengthUnits * 0.025, -lengthUnits * 0.49]
  ];

  const bellGeom = new THREE.ConeGeometry(lengthUnits * 0.036, lengthUnits * 0.09, 18, 1, true);
  bellGeom.rotateX(Math.PI / 2);

  for (const [x, y, z] of offsets) {
    const bell = new THREE.Mesh(bellGeom, bellMat.clone());
    bell.position.set(x, y, z);
    group.add(bell);
    glowMeshes.push(bell);
  }

  return { group, glowMeshes };
}

function buildProceduralShuttleFallback(
  shuttleId: ShuttleId,
  lengthUnits: number,
  envMap: THREE.Texture | null
): LoadedShuttleAsset {
  const root = new THREE.Group();
  root.name = `procedural_${shuttleId}`;

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: '#f0f4f8',
    metalness: 0.15,
    roughness: 0.35,
    clearcoat: 0.3,
    envMap,
    envMapIntensity: 1.2
  });

  const blackTileMat = new THREE.MeshStandardMaterial({
    color: '#181b20',
    metalness: 0.1,
    roughness: 0.65,
    envMap
  });

  // Main cylindrical fuselage (+Z forward)
  const fuselageGeom = new THREE.CylinderGeometry(
    lengthUnits * 0.085,
    lengthUnits * 0.095,
    lengthUnits * 0.66,
    24
  );
  fuselageGeom.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeom, whiteMat);
  fuselage.position.z = -lengthUnits * 0.04;
  root.add(fuselage);

  // Ogive nose cone (+Z)
  const noseGeom = new THREE.ConeGeometry(lengthUnits * 0.085, lengthUnits * 0.26, 24);
  noseGeom.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeom, whiteMat);
  nose.position.z = lengthUnits * 0.41;
  root.add(nose);

  // RCC Carbon Nose Cap
  const capGeom = new THREE.SphereGeometry(lengthUnits * 0.032, 16, 12);
  const cap = new THREE.Mesh(capGeom, blackTileMat);
  cap.position.z = lengthUnits * 0.51;
  root.add(cap);

  // Delta Wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, lengthUnits * 0.25);
  wingShape.lineTo(lengthUnits * 0.34, -lengthUnits * 0.36);
  wingShape.lineTo(0, -lengthUnits * 0.36);
  wingShape.closePath();

  const wingGeom = new THREE.ExtrudeGeometry(wingShape, {
    depth: lengthUnits * 0.016,
    bevelEnabled: true,
    bevelThickness: lengthUnits * 0.004,
    bevelSize: lengthUnits * 0.004
  });
  wingGeom.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeom, whiteMat);
  rightWing.position.set(0, -lengthUnits * 0.045, -lengthUnits * 0.05);
  root.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  root.add(leftWing);

  // Dorsal Vertical Stabilizer (+Y)
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(-lengthUnits * 0.22, 0);
  tailShape.lineTo(-lengthUnits * 0.28, lengthUnits * 0.24);
  tailShape.lineTo(-lengthUnits * 0.14, lengthUnits * 0.24);
  tailShape.closePath();

  const tailGeom = new THREE.ExtrudeGeometry(tailShape, {
    depth: lengthUnits * 0.014,
    bevelEnabled: false
  });
  tailGeom.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeom, whiteMat);
  tail.position.set(-lengthUnits * 0.007, lengthUnits * 0.07, -lengthUnits * 0.22);
  root.add(tail);

  const aft = buildAftEngineCluster(lengthUnits, envMap);
  root.add(aft.group);

  return {
    root,
    engineGlowMeshes: aft.glowMeshes,
    isFallback: true
  };
}

function buildProceduralAstronautFallback(
  heightUnits: number,
  envMap: THREE.Texture | null
): LoadedAstronautAsset {
  const root = new THREE.Group();
  root.name = 'procedural_eva_astronaut';

  const suitMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    roughness: 0.45,
    metalness: 0.1,
    envMap
  });
  const goldVisorMat = new THREE.MeshPhysicalMaterial({
    color: '#fbbf24',
    metalness: 0.9,
    roughness: 0.08,
    envMap,
    envMapIntensity: 1.8
  });

  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(heightUnits * 0.16, heightUnits * 0.26, 8, 16),
    suitMat
  );
  root.add(torso);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(heightUnits * 0.15, 18, 16), suitMat);
  helmet.position.y = heightUnits * 0.32;
  root.add(helmet);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(heightUnits * 0.125, 16, 14), goldVisorMat);
  visor.position.set(0, heightUnits * 0.32, heightUnits * 0.055);
  root.add(visor);

  const plss = new THREE.Mesh(
    new THREE.BoxGeometry(heightUnits * 0.26, heightUnits * 0.34, heightUnits * 0.14),
    suitMat
  );
  plss.position.set(0, heightUnits * 0.05, -heightUnits * 0.16);
  root.add(plss);

  return { root, visorMesh: visor, isFallback: true };
}