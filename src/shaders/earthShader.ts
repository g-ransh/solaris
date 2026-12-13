import * as THREE from 'three';

/**
 * Generates high-resolution procedural equirectangular textures for Earth
 * (daytime continents/oceans/icecaps, specular ocean mask, bump map, and city lights)
 * so the custom GLSL shader renders photorealistic detail immediately without external network deps.
 */
export function createEarthTextures(): {
  dayMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  specularMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 512;

  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = width;
  dayCanvas.height = height;
  const dayCtx = dayCanvas.getContext('2d')!;

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = width;
  nightCanvas.height = height;
  const nightCtx = nightCanvas.getContext('2d')!;

  const specCanvas = document.createElement('canvas');
  specCanvas.width = width;
  specCanvas.height = height;
  const specCtx = specCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bumpCtx = bumpCanvas.getContext('2d')!;

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = width;
  cloudCanvas.height = height;
  const cloudCtx = cloudCanvas.getContext('2d')!;

  const dayImg = dayCtx.createImageData(width, height);
  const nightImg = nightCtx.createImageData(width, height);
  const specImg = specCtx.createImageData(width, height);
  const bumpImg = bumpCtx.createImageData(width, height);
  const cloudImg = cloudCtx.createImageData(width, height);

  // Deterministic 3D value noise for seamless spherical mapping
  const hash = (x: number, y: number, z: number): number => {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  };

  const noise3D = (x: number, y: number, z: number): number => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const uz = fz * fz * (3 - 2 * fz);

    const n000 = hash(ix, iy, iz);
    const n100 = hash(ix + 1, iy, iz);
    const n010 = hash(ix, iy + 1, iz);
    const n110 = hash(ix + 1, iy + 1, iz);
    const n001 = hash(ix, iy, iz + 1);
    const n101 = hash(ix + 1, iy, iz + 1);
    const n011 = hash(ix, iy + 1, iz + 1);
    const n111 = hash(ix + 1, iy + 1, iz + 1);

    const nx00 = n000 + (n100 - n000) * ux;
    const nx10 = n010 + (n110 - n010) * ux;
    const nx01 = n001 + (n101 - n001) * ux;
    const nx11 = n011 + (n111 - n011) * ux;

    const nxy0 = nx00 + (nx10 - nx00) * uy;
    const nxy1 = nx01 + (nx11 - nx01) * uy;

    return nxy0 + (nxy1 - nxy0) * uz;
  };

  const fbm = (x: number, y: number, z: number, octaves: number): number => {
    let value = 0;
    let amp = 0.5;
    let freq = 1.0;
    for (let i = 0; i < octaves; i++) {
      value += amp * noise3D(x * freq, y * freq, z * freq);
      freq *= 2.05;
      amp *= 0.5;
    }
    return value;
  };

  // Approximate continental centers in 3D unit sphere space for recognizable landmass silhouettes
  const continentCenters: Array<[number, number, number, number]> = [
    [-0.55, 0.55, 0.62, 0.52],  // North America
    [-0.45, -0.28, 0.84, 0.42], // South America
    [0.18, 0.68, -0.71, 0.48],  // Europe
    [0.32, 0.12, -0.93, 0.56],  // Africa
    [0.75, 0.52, -0.40, 0.68],  // Asia
    [0.78, -0.45, 0.42, 0.34],  // Australia
    [0.0, -0.96, 0.0, 0.46]     // Antarctica
  ];

  for (let py = 0; py < height; py++) {
    const v = py / (height - 1);
    const theta = v * Math.PI; // 0 (north pole) -> PI (south pole)
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    const latAbs = Math.abs(cosTheta);

    for (let px = 0; px < width; px++) {
      const u = px / (width - 1);
      const phi = u * Math.PI * 2;
      const sx = sinTheta * Math.cos(phi);
      const sy = cosTheta;
      const sz = sinTheta * Math.sin(phi);

      let continentBias = 0;
      for (let c = 0; c < continentCenters.length; c++) {
        const [cx, cy, cz, radius] = continentCenters[c];
        const dx = sx - cx;
        const dy = sy - cy;
        const dz = sz - cz;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < radius * 1.45) {
          continentBias = Math.max(continentBias, 1.0 - dist / (radius * 1.45));
        }
      }

      const n = fbm(sx * 2.6 + 3.1, sy * 2.6 - 1.4, sz * 2.6 + 5.7, 5);
      const detail = fbm(sx * 12.0, sy * 12.0, sz * 12.0, 3);
      const elevation = continentBias * 0.62 + n * 0.68 + detail * 0.12 - 0.56;

      const idx = (py * width + px) * 4;
      const isPolarIce = latAbs > 0.88 + (n - 0.5) * 0.12;

      if (isPolarIce) {
        // Polar ice sheet
        dayImg.data[idx] = 238;
        dayImg.data[idx + 1] = 244;
        dayImg.data[idx + 2] = 250;
        dayImg.data[idx + 3] = 255;

        specImg.data[idx] = 60;
        specImg.data[idx + 1] = 60;
        specImg.data[idx + 2] = 60;
        specImg.data[idx + 3] = 255;

        bumpImg.data[idx] = 155;
        bumpImg.data[idx + 1] = 155;
        bumpImg.data[idx + 2] = 155;
        bumpImg.data[idx + 3] = 255;
      } else if (elevation <= 0) {
        // Deep to coastal ocean bathymetry
        const depth = Math.min(1, Math.abs(elevation) * 3.2);
        const r = Math.round(12 + (1 - depth) * 26);
        const g = Math.round(42 + (1 - depth) * 78);
        const b = Math.round(98 + (1 - depth) * 86);
        dayImg.data[idx] = r;
        dayImg.data[idx + 1] = g;
        dayImg.data[idx + 2] = b;
        dayImg.data[idx + 3] = 255;

        // High specular reflectivity on water
        specImg.data[idx] = 235;
        specImg.data[idx + 1] = 235;
        specImg.data[idx + 2] = 235;
        specImg.data[idx + 3] = 255;

        bumpImg.data[idx] = 95;
        bumpImg.data[idx + 1] = 95;
        bumpImg.data[idx + 2] = 95;
        bumpImg.data[idx + 3] = 255;
      } else {
        // Land biomes (forests, steppes, deserts, mountain ridges)
        const moisture = fbm(sx * 4.2 - 2.0, sy * 4.2 + 4.1, sz * 4.2 - 3.3, 4);
        const alt = Math.min(1, elevation * 2.4);

        let r = 46;
        let g = 104;
        let b = 48;

        if (alt > 0.68) {
          // Snow-capped mountain ranges
          const snow = Math.min(1, (alt - 0.68) * 3.5);
          r = Math.round(128 + snow * 115);
          g = Math.round(122 + snow * 120);
          b = Math.round(115 + snow * 130);
        } else if (moisture < 0.43 && latAbs < 0.55) {
          // Arid desert belts
          r = Math.round(188 + detail * 35);
          g = Math.round(154 + detail * 28);
          b = Math.round(104 + detail * 20);
        } else {
          // Temperate & tropical vegetation
          r = Math.round(34 + moisture * 42 + alt * 35);
          g = Math.round(88 + moisture * 46 + alt * 22);
          b = Math.round(42 + moisture * 22 + alt * 18);
        }

        dayImg.data[idx] = Math.min(255, r);
        dayImg.data[idx + 1] = Math.min(255, g);
        dayImg.data[idx + 2] = Math.min(255, b);
        dayImg.data[idx + 3] = 255;

        // Low specular on land
        specImg.data[idx] = 18;
        specImg.data[idx + 1] = 18;
        specImg.data[idx + 2] = 18;
        specImg.data[idx + 3] = 255;

        const bumpVal = Math.min(255, Math.round(115 + alt * 140));
        bumpImg.data[idx] = bumpVal;
        bumpImg.data[idx + 1] = bumpVal;
        bumpImg.data[idx + 2] = bumpVal;
        bumpImg.data[idx + 3] = 255;

        // Nighttime city light clusters concentrated near coastlines & mid-latitudes
        const coastalFactor = Math.exp(-Math.pow((elevation - 0.045) * 14, 2));
        const latFactor = latAbs < 0.72 ? 1.0 : 0.0;
        const urbanNoise = fbm(sx * 18.0 + 7.2, sy * 18.0 - 2.5, sz * 18.0 + 1.9, 3);
        const microSparks = hash(px * 1.37, py * 2.91, 4.2);

        if (coastalFactor * latFactor > 0.28 && urbanNoise > 0.56 && microSparks > 0.45) {
          const intensity = Math.min(1, (urbanNoise - 0.52) * 3.8 * coastalFactor);
          nightImg.data[idx] = Math.round(255 * intensity);
          nightImg.data[idx + 1] = Math.round(196 * intensity);
          nightImg.data[idx + 2] = Math.round(92 * intensity);
          nightImg.data[idx + 3] = 255;
        } else {
          nightImg.data[idx] = 0;
          nightImg.data[idx + 1] = 0;
          nightImg.data[idx + 2] = 0;
          nightImg.data[idx + 3] = 255;
        }
      }

      // Swirling cyclonic cloud layer
      const swirl = fbm(sx * 3.4, sy * 5.2, sz * 3.4, 4);
      const cNoise = fbm(
        sx * 4.5 + swirl * 1.4,
        sy * 6.0 - swirl * 0.9,
        sz * 4.5 + swirl * 1.2,
        5
      );
      const cloudAlpha = Math.max(0, Math.min(255, Math.round((cNoise - 0.47) * 620)));
      cloudImg.data[idx] = 250;
      cloudImg.data[idx + 1] = 252;
      cloudImg.data[idx + 2] = 255;
      cloudImg.data[idx + 3] = cloudAlpha;
    }
  }

  dayCtx.putImageData(dayImg, 0, 0);
  nightCtx.putImageData(nightImg, 0, 0);
  specCtx.putImageData(specImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  cloudCtx.putImageData(cloudImg, 0, 0);

  const dayMap = new THREE.CanvasTexture(dayCanvas);
  dayMap.colorSpace = THREE.SRGBColorSpace;
  dayMap.wrapS = THREE.RepeatWrapping;

  const nightMap = new THREE.CanvasTexture(nightCanvas);
  nightMap.colorSpace = THREE.SRGBColorSpace;
  nightMap.wrapS = THREE.RepeatWrapping;

  const specularMap = new THREE.CanvasTexture(specCanvas);
  specularMap.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;

  return { dayMap, nightMap, specularMap, bumpMap, cloudMap };
}

/**
 * Custom GLSL ShaderMaterial for Earth:
 * - Smooth solar day/night terminator blending
 * - Illuminated city lights on the night hemisphere
 * - Specular ocean sun glint masked by ocean specular map
 * - Subtle Rayleigh atmospheric limb scatter
 */
export function createEarthSurfaceMaterial(textures: {
  dayMap: THREE.Texture;
  nightMap: THREE.Texture;
  specularMap: THREE.Texture;
  bumpMap: THREE.Texture;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: textures.dayMap },
      uNightMap: { value: textures.nightMap },
      uSpecularMap: { value: textures.specularMap },
      uBumpMap: { value: textures.bumpMap },
      uSunDirection: { value: new THREE.Vector3(1, 0, 0) },
      uCityLightIntensity: { value: 1.85 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uSpecularMap;
      uniform sampler2D uBumpMap;
      uniform vec3 uSunDirection;
      uniform float uCityLightIntensity;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDirection);
        vec3 V = normalize(cameraPosition - vWorldPosition);

        // Perturb normal slightly using bump gradient for crisp terrain relief
        vec2 texel = vec2(1.0 / 1024.0, 1.0 / 512.0);
        float hL = texture2D(uBumpMap, vUv - vec2(texel.x, 0.0)).r;
        float hR = texture2D(uBumpMap, vUv + vec2(texel.x, 0.0)).r;
        float hD = texture2D(uBumpMap, vUv - vec2(0.0, texel.y)).r;
        float hU = texture2D(uBumpMap, vUv + vec2(0.0, texel.y)).r;
        vec3 bumpPerturb = vec3((hL - hR) * 1.4, (hD - hU) * 1.4, 0.0);
        vec3 bumpedN = normalize(N + bumpPerturb * 0.18);

        float ndotl = dot(bumpedN, L);
        float rawNdotL = dot(N, L);

        // Smooth terminator transition from twilight into full daylight
        float dayFactor = smoothstep(-0.14, 0.22, rawNdotL);
        float diffuse = max(0.0, ndotl);

        vec3 dayColor = texture2D(uDayMap, vUv).rgb * (0.04 + 1.15 * diffuse);

        // Twilight warm scattering band right along the terminator
        float twilightBand = exp(-pow((rawNdotL - 0.01) * 9.5, 2.0));
        vec3 twilightTint = vec3(0.45, 0.18, 0.07) * twilightBand * 0.45;

        // Specular ocean reflection (Blinn-Phong)
        float specMask = texture2D(uSpecularMap, vUv).r;
        vec3 H = normalize(L + V);
        float specAngle = max(0.0, dot(bumpedN, H));
        float specular = pow(specAngle, 56.0) * specMask * smoothstep(0.0, 0.18, rawNdotL) * 0.95;
        vec3 specColor = vec3(1.0, 0.96, 0.88) * specular;

        // Night-side city lights masked strictly to dark hemisphere
        float nightFactor = 1.0 - smoothstep(-0.22, 0.08, rawNdotL);
        vec3 cityLights = texture2D(uNightMap, vUv).rgb * nightFactor * uCityLightIntensity;

        // Subtle Rayleigh atmospheric rim scatter on sunlit limb
        float rim = 1.0 - max(0.0, dot(N, V));
        float sunLimb = smoothstep(-0.25, 0.4, rawNdotL);
        vec3 atmosphereRim = vec3(0.24, 0.56, 1.0) * pow(rim, 3.6) * sunLimb * 0.65;

        vec3 finalColor = mix(cityLights + vec3(0.006, 0.01, 0.02), dayColor + specColor, dayFactor)
                        + twilightTint
                        + atmosphereRim;

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `
  });
}

/**
 * Fresnel Atmospheric Glow ShaderMaterial for Earth, Venus, Mars, and Gas/Ice Giants
 */
export function createAtmosphereMaterial(
  colorHex: string,
  intensity = 0.85,
  power = 3.8
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uSunDirection: { value: new THREE.Vector3(1, 0, 0) },
      uIntensity: { value: intensity },
      uPower: { value: power }
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSunDirection;
      uniform float uIntensity;
      uniform float uPower;

      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPosition);
        vec3 L = normalize(uSunDirection);

        // BackSide normal points inward, so dot(-N, V) is 1 at center and 0 at limb
        float viewDot = clamp(dot(-N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - viewDot, uPower);

        // Day-side enhancement so night limb has subtle airglow while day limb shines
        float sunExposure = smoothstep(-0.35, 0.45, dot(-N, L));
        float alpha = fresnel * uIntensity * (0.22 + 0.88 * sunExposure);

        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 1.0));
      }
    `
  });
}

/**
 * Volumetric Main Engine Exhaust Plume ShaderMaterial with Mach shock diamonds
 */
export function createExhaustPlumeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uThrottle: { value: 0 }
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uThrottle;
      varying vec2 vUv;

      void main() {
        if (uThrottle <= 0.01) discard;

        // vUv.y = 1.0 at nozzle exit, 0.0 at plume tail
        float axial = vUv.y;
        float radial = abs(vUv.x - 0.5) * 2.0;

        // Core plasma cone & Mach shock diamond standing waves
        float wave = sin(axial * 28.0 + uTime * 42.0) * 0.5 + 0.5;
        float machDiamonds = pow(wave, 3.0) * smoothstep(0.15, 0.95, axial) * (1.0 - radial);

        float core = exp(-radial * radial * 5.5) * pow(axial, 0.75);
        float outerPlume = exp(-radial * radial * 2.1) * pow(axial, 1.15);

        vec3 innerColor = vec3(0.75, 0.92, 1.0);
        vec3 outerColor = vec3(1.0, 0.58, 0.16);
        vec3 color = mix(outerColor, innerColor, clamp(core * 1.2 + machDiamonds * 0.7, 0.0, 1.0));

        float flicker = 0.92 + 0.08 * sin(uTime * 65.0 + axial * 14.0);
        float alpha = (outerPlume * 0.75 + machDiamonds * 0.65) * uThrottle * flicker;

        gl_FragColor = vec4(color * (1.4 + uThrottle * 1.2), clamp(alpha, 0.0, 1.0));
      }
    `
  });
}