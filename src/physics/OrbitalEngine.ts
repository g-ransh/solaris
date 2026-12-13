import * as THREE from 'three';
import {
  CelestialBodyConfig,
  CelestialId,
  CelestialState,
  HohmannTransferPlan,
  KeplerianElements,
  SASMode,
  ShuttleId,
  ShuttleState,
  TrajectoryPrediction
} from '../types/simulation';

/** Gravitational constant G in km^3 / (kg * s^2) */
export const G_KM3_KG_S2 = 6.6743e-20;
/** Standard gravity g0 in m/s^2 */
export const G0_MS2 = 9.80665;
/** Astronomical Unit in km */
export const AU_KM = 149_597_870.7;

/**
 * Complete Solar System Dataset (Sun, 8 Planets, Pluto, and Major Moons including Phobos & Deimos)
 */
export const CELESTIAL_CONFIGS: CelestialBodyConfig[] = [
  {
    id: 'sun',
    name: 'Sun',
    type: 'star',
    parentId: null,
    radiusKm: 696_340,
    visualRadius: 9.5,
    muKm3s2: 1.32712440018e11,
    massKg: 1.9885e30,
    soiRadiusKm: 1e12,
    semiMajorAxisKm: 0,
    visualOrbitRadius: 0,
    eccentricity: 0,
    inclinationDeg: 0,
    lanDeg: 0,
    argPeriapsisDeg: 0,
    meanAnomalyEpochRad: 0,
    axialTiltDeg: 7.25,
    rotationPeriodHours: 609.12,
    color: '#ffcf54',
    secondaryColor: '#ff6a00',
    atmosphereColor: '#ff9d2e',
    atmosphereIntensity: 1.15,
    facts: {
      dayLength: '25.38 Earth days (equator)',
      orbitalPeriod: '230M yrs (Galactic Center)',
      surfaceTemp: '5,778 K (Photosphere)',
      gravity: '274.0 m/s² (27.9 g)',
      description: 'G2V main-sequence yellow dwarf containing 99.86% of the Solar System mass.'
    }
  },
  {
    id: 'mercury',
    name: 'Mercury',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 2_439.7,
    visualRadius: 0.95,
    muKm3s2: 22_032,
    massKg: 3.3011e23,
    soiRadiusKm: 112_000,
    semiMajorAxisKm: 57_909_050,
    visualOrbitRadius: 24,
    eccentricity: 0.2056,
    inclinationDeg: 7.0,
    lanDeg: 48.33,
    argPeriapsisDeg: 29.12,
    meanAnomalyEpochRad: 3.05,
    axialTiltDeg: 0.03,
    rotationPeriodHours: 1407.6,
    color: '#9e978e',
    secondaryColor: '#5c564f',
    facts: {
      dayLength: '58.65 Earth days',
      orbitalPeriod: '87.97 Earth days',
      surfaceTemp: '100 K – 700 K',
      gravity: '3.70 m/s² (0.38 g)',
      description: 'Smallest and innermost terrestrial planet with an oversized iron-nickel core.'
    }
  },
  {
    id: 'venus',
    name: 'Venus',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 6_051.8,
    visualRadius: 2.35,
    muKm3s2: 324_859,
    massKg: 4.8675e24,
    soiRadiusKm: 616_000,
    semiMajorAxisKm: 108_208_000,
    visualOrbitRadius: 38,
    eccentricity: 0.0068,
    inclinationDeg: 3.39,
    lanDeg: 76.68,
    argPeriapsisDeg: 54.88,
    meanAnomalyEpochRad: 0.88,
    axialTiltDeg: 177.36,
    rotationPeriodHours: -5832.5,
    color: '#e6c27a',
    secondaryColor: '#b8863b',
    atmosphereColor: '#ffd485',
    atmosphereIntensity: 0.78,
    facts: {
      dayLength: '243.02 Earth days (retrograde)',
      orbitalPeriod: '224.70 Earth days',
      surfaceTemp: '737 K (464 °C)',
      gravity: '8.87 m/s² (0.90 g)',
      description: 'Supercritical CO₂ greenhouse world shrouded in reflective sulfuric acid clouds.'
    }
  },
  {
    id: 'earth',
    name: 'Earth',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 6_371.0,
    visualRadius: 2.6,
    muKm3s2: 398_600.4418,
    massKg: 5.97237e24,
    soiRadiusKm: 925_000,
    semiMajorAxisKm: 149_598_023,
    visualOrbitRadius: 62,
    eccentricity: 0.0167,
    inclinationDeg: 0.0,
    lanDeg: -11.26,
    argPeriapsisDeg: 114.21,
    meanAnomalyEpochRad: 1.75,
    axialTiltDeg: 23.44,
    rotationPeriodHours: 23.9345,
    color: '#2b6cb0',
    secondaryColor: '#38a169',
    atmosphereColor: '#4da6ff',
    atmosphereIntensity: 0.92,
    facts: {
      dayLength: '23h 56m 4s (sidereal)',
      orbitalPeriod: '365.256 days',
      surfaceTemp: '288 K (15 °C mean)',
      gravity: '9.807 m/s² (1.00 g)',
      description: 'Oceanic terrestrial world hosting the Orbital Space Station launch hub in LEO.'
    }
  },
  {
    id: 'moon',
    name: 'Moon',
    type: 'moon',
    parentId: 'earth',
    radiusKm: 1_737.4,
    visualRadius: 0.68,
    muKm3s2: 4_902.8,
    massKg: 7.342e22,
    soiRadiusKm: 66_100,
    semiMajorAxisKm: 384_400,
    visualOrbitRadius: 10.5,
    eccentricity: 0.0549,
    inclinationDeg: 5.145,
    lanDeg: 125.08,
    argPeriapsisDeg: 318.15,
    meanAnomalyEpochRad: 2.35,
    axialTiltDeg: 6.68,
    rotationPeriodHours: 655.72,
    color: '#b8b8b8',
    secondaryColor: '#787878',
    facts: {
      dayLength: '27.32 Earth days (tidally locked)',
      orbitalPeriod: '27.32 Earth days',
      surfaceTemp: '100 K – 390 K',
      gravity: '1.62 m/s² (0.165 g)',
      description: 'Earth’s sole natural satellite and primary cislunar staging destination.'
    }
  },
  {
    id: 'mars',
    name: 'Mars',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 3_389.5,
    visualRadius: 1.5,
    muKm3s2: 42_828.37,
    massKg: 6.4171e23,
    soiRadiusKm: 577_000,
    semiMajorAxisKm: 227_939_200,
    visualOrbitRadius: 88,
    eccentricity: 0.0934,
    inclinationDeg: 1.85,
    lanDeg: 49.58,
    argPeriapsisDeg: 286.5,
    meanAnomalyEpochRad: 0.34,
    axialTiltDeg: 25.19,
    rotationPeriodHours: 24.6229,
    color: '#c95b38',
    secondaryColor: '#7a2e19',
    atmosphereColor: '#e88b68',
    atmosphereIntensity: 0.52,
    facts: {
      dayLength: '24h 37m 22s (1 Sol)',
      orbitalPeriod: '686.98 Earth days',
      surfaceTemp: '210 K (-63 °C mean)',
      gravity: '3.72 m/s² (0.38 g)',
      description: 'Iron-oxide desert world featuring Olympus Mons, Valles Marineris, and polar CO₂ caps.'
    }
  },
  {
    id: 'phobos',
    name: 'Phobos',
    type: 'moon',
    parentId: 'mars',
    radiusKm: 11.27,
    visualRadius: 0.16,
    muKm3s2: 0.000711,
    massKg: 1.0659e16,
    soiRadiusKm: 25,
    semiMajorAxisKm: 9_376,
    visualOrbitRadius: 2.55,
    eccentricity: 0.0151,
    inclinationDeg: 1.09,
    lanDeg: 164.9,
    argPeriapsisDeg: 150.2,
    meanAnomalyEpochRad: 1.1,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 7.65,
    color: '#85776b',
    secondaryColor: '#544a42',
    irregularScale: [1.32, 0.92, 0.84],
    facts: {
      dayLength: '7h 39m (tidally locked)',
      orbitalPeriod: '7h 39m (sub-synchronous)',
      surfaceTemp: '233 K (-40 °C)',
      gravity: '0.0057 m/s²',
      description: 'Grooved, potato-shaped inner Martian moon orbiting below synchronous altitude.'
    }
  },
  {
    id: 'deimos',
    name: 'Deimos',
    type: 'moon',
    parentId: 'mars',
    radiusKm: 6.2,
    visualRadius: 0.12,
    muKm3s2: 0.000098,
    massKg: 1.4762e15,
    soiRadiusKm: 15,
    semiMajorAxisKm: 23_463,
    visualOrbitRadius: 3.6,
    eccentricity: 0.00033,
    inclinationDeg: 0.93,
    lanDeg: 339.6,
    argPeriapsisDeg: 260.7,
    meanAnomalyEpochRad: 4.1,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 30.3,
    color: '#9c8f82',
    secondaryColor: '#695f56',
    irregularScale: [1.24, 0.96, 0.88],
    facts: {
      dayLength: '30h 18m (tidally locked)',
      orbitalPeriod: '30h 18m',
      surfaceTemp: '233 K (-40 °C)',
      gravity: '0.003 m/s²',
      description: 'Smooth regolith-blanketed outer Martian moon with irregular tri-axial geometry.'
    }
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 69_911,
    visualRadius: 6.4,
    muKm3s2: 1.26686534e8,
    massKg: 1.8982e27,
    soiRadiusKm: 48_200_000,
    semiMajorAxisKm: 778_570_000,
    visualOrbitRadius: 138,
    eccentricity: 0.0489,
    inclinationDeg: 1.303,
    lanDeg: 100.46,
    argPeriapsisDeg: 273.87,
    meanAnomalyEpochRad: 0.35,
    axialTiltDeg: 3.13,
    rotationPeriodHours: 9.925,
    color: '#d8b48a',
    secondaryColor: '#9c5230',
    atmosphereColor: '#e6c39c',
    atmosphereIntensity: 0.55,
    facts: {
      dayLength: '9h 55m 30s',
      orbitalPeriod: '11.86 Earth years',
      surfaceTemp: '165 K (1 bar level)',
      gravity: '24.79 m/s² (2.53 g)',
      description: 'Largest gas giant in the Solar System, banded by ammonia clouds and the Great Red Spot.'
    }
  },
  {
    id: 'io',
    name: 'Io',
    type: 'moon',
    parentId: 'jupiter',
    radiusKm: 1_821.6,
    visualRadius: 0.42,
    muKm3s2: 5_959.9,
    massKg: 8.9319e22,
    soiRadiusKm: 7_800,
    semiMajorAxisKm: 421_700,
    visualOrbitRadius: 8.4,
    eccentricity: 0.0041,
    inclinationDeg: 0.05,
    lanDeg: 43.9,
    argPeriapsisDeg: 84.1,
    meanAnomalyEpochRad: 0.6,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 42.46,
    color: '#ebd349',
    secondaryColor: '#b55618',
    facts: {
      dayLength: '42h 28m',
      orbitalPeriod: '1.769 Earth days',
      surfaceTemp: '110 K (volcanic hotspots 1,600 K)',
      gravity: '1.796 m/s²',
      description: 'Most geologically active body in the Solar System due to Laplace tidal heating.'
    }
  },
  {
    id: 'europa',
    name: 'Europa',
    type: 'moon',
    parentId: 'jupiter',
    radiusKm: 1_560.8,
    visualRadius: 0.38,
    muKm3s2: 3_202.7,
    massKg: 4.7998e22,
    soiRadiusKm: 9_600,
    semiMajorAxisKm: 671_034,
    visualOrbitRadius: 10.1,
    eccentricity: 0.009,
    inclinationDeg: 0.47,
    lanDeg: 219.1,
    argPeriapsisDeg: 88.9,
    meanAnomalyEpochRad: 2.1,
    axialTiltDeg: 0.1,
    rotationPeriodHours: 85.22,
    color: '#d9d2c5',
    secondaryColor: '#9e6b4b',
    facts: {
      dayLength: '3.551 Earth days',
      orbitalPeriod: '3.551 Earth days',
      surfaceTemp: '102 K (-171 °C)',
      gravity: '1.314 m/s²',
      description: 'Fractured water-ice crust concealing a global subsurface saltwater ocean.'
    }
  },
  {
    id: 'ganymede',
    name: 'Ganymede',
    type: 'moon',
    parentId: 'jupiter',
    radiusKm: 2_634.1,
    visualRadius: 0.56,
    muKm3s2: 9_887.8,
    massKg: 1.4819e23,
    soiRadiusKm: 24_000,
    semiMajorAxisKm: 1_070_412,
    visualOrbitRadius: 12.2,
    eccentricity: 0.0013,
    inclinationDeg: 0.2,
    lanDeg: 63.5,
    argPeriapsisDeg: 192.4,
    meanAnomalyEpochRad: 4.4,
    axialTiltDeg: 0.2,
    rotationPeriodHours: 171.7,
    color: '#9c9286',
    secondaryColor: '#5e564d',
    facts: {
      dayLength: '7.155 Earth days',
      orbitalPeriod: '7.155 Earth days',
      surfaceTemp: '110 K (-163 °C)',
      gravity: '1.428 m/s²',
      description: 'Largest moon in the Solar System (larger than Mercury) with its own magnetosphere.'
    }
  },
  {
    id: 'callisto',
    name: 'Callisto',
    type: 'moon',
    parentId: 'jupiter',
    radiusKm: 2_410.3,
    visualRadius: 0.5,
    muKm3s2: 7_179.3,
    massKg: 1.0759e23,
    soiRadiusKm: 37_000,
    semiMajorAxisKm: 1_882_709,
    visualOrbitRadius: 14.8,
    eccentricity: 0.0074,
    inclinationDeg: 0.19,
    lanDeg: 298.8,
    argPeriapsisDeg: 52.6,
    meanAnomalyEpochRad: 5.5,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 400.5,
    color: '#736a60',
    secondaryColor: '#423c36',
    facts: {
      dayLength: '16.689 Earth days',
      orbitalPeriod: '16.689 Earth days',
      surfaceTemp: '134 K (-139 °C)',
      gravity: '1.235 m/s²',
      description: 'Ancient heavily cratered rock-ice moon orbiting outside Jupiter’s main radiation belt.'
    }
  },
  {
    id: 'saturn',
    name: 'Saturn',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 58_232,
    visualRadius: 5.3,
    muKm3s2: 3.7931187e7,
    massKg: 5.6834e26,
    soiRadiusKm: 54_800_000,
    semiMajorAxisKm: 1_433_530_000,
    visualOrbitRadius: 186,
    eccentricity: 0.0565,
    inclinationDeg: 2.485,
    lanDeg: 113.66,
    argPeriapsisDeg: 339.39,
    meanAnomalyEpochRad: 5.53,
    axialTiltDeg: 26.73,
    rotationPeriodHours: 10.656,
    color: '#e8d09b',
    secondaryColor: '#b5975c',
    atmosphereColor: '#f2dea8',
    atmosphereIntensity: 0.48,
    rings: {
      innerRadiusMult: 1.28,
      outerRadiusMult: 2.38,
      colorInner: '#d8c39e',
      colorOuter: '#8f7d61',
      opacity: 0.88
    },
    facts: {
      dayLength: '10h 33m 38s',
      orbitalPeriod: '29.45 Earth years',
      surfaceTemp: '134 K (-139 °C)',
      gravity: '10.44 m/s² (1.06 g)',
      description: 'Ringed gas giant encircled by complex icy A, B, and C rings with Cassini Division.'
    }
  },
  {
    id: 'titan',
    name: 'Titan',
    type: 'moon',
    parentId: 'saturn',
    radiusKm: 2_574.7,
    visualRadius: 0.54,
    muKm3s2: 8_978.1,
    massKg: 1.3452e23,
    soiRadiusKm: 44_000,
    semiMajorAxisKm: 1_221_870,
    visualOrbitRadius: 14.5,
    eccentricity: 0.0288,
    inclinationDeg: 0.35,
    lanDeg: 28.0,
    argPeriapsisDeg: 180.5,
    meanAnomalyEpochRad: 1.9,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 382.68,
    color: '#d99b38',
    secondaryColor: '#9c681c',
    atmosphereColor: '#f0b44c',
    atmosphereIntensity: 0.72,
    facts: {
      dayLength: '15.945 Earth days',
      orbitalPeriod: '15.945 Earth days',
      surfaceTemp: '93.7 K (-179.5 °C)',
      gravity: '1.352 m/s²',
      description: 'Thick nitrogen-methane atmosphere and liquid hydrocarbon lakes on a cryogenic crust.'
    }
  },
  {
    id: 'enceladus',
    name: 'Enceladus',
    type: 'moon',
    parentId: 'saturn',
    radiusKm: 252.1,
    visualRadius: 0.24,
    muKm3s2: 7.21,
    massKg: 1.0802e20,
    soiRadiusKm: 490,
    semiMajorAxisKm: 237_948,
    visualOrbitRadius: 13.0,
    eccentricity: 0.0047,
    inclinationDeg: 0.02,
    lanDeg: 120.0,
    argPeriapsisDeg: 40.0,
    meanAnomalyEpochRad: 3.7,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 32.88,
    color: '#f5f9ff',
    secondaryColor: '#b5d0eb',
    facts: {
      dayLength: '32h 53m',
      orbitalPeriod: '1.370 Earth days',
      surfaceTemp: '75 K (-198 °C)',
      gravity: '0.113 m/s²',
      description: 'High-albedo icy moon venting cryovolcanic water plumes that feed Saturn’s E-ring.'
    }
  },
  {
    id: 'uranus',
    name: 'Uranus',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 25_362,
    visualRadius: 3.6,
    muKm3s2: 5.793939e6,
    massKg: 8.681e25,
    soiRadiusKm: 51_800_000,
    semiMajorAxisKm: 2_872_460_000,
    visualOrbitRadius: 232,
    eccentricity: 0.0457,
    inclinationDeg: 0.773,
    lanDeg: 74.0,
    argPeriapsisDeg: 96.99,
    meanAnomalyEpochRad: 2.49,
    axialTiltDeg: 97.77,
    rotationPeriodHours: -17.24,
    color: '#7de3f4',
    secondaryColor: '#48b5c9',
    atmosphereColor: '#9ef2ff',
    atmosphereIntensity: 0.62,
    rings: {
      innerRadiusMult: 1.55,
      outerRadiusMult: 1.98,
      colorInner: '#8ccad4',
      colorOuter: '#4c7b82',
      opacity: 0.42
    },
    facts: {
      dayLength: '17h 14m 24s (retrograde)',
      orbitalPeriod: '84.02 Earth years',
      surfaceTemp: '76 K (-197 °C)',
      gravity: '8.69 m/s² (0.89 g)',
      description: 'Ice giant rotating nearly on its side (97.8° axial tilt) with faint vertical rings.'
    }
  },
  {
    id: 'titania',
    name: 'Titania',
    type: 'moon',
    parentId: 'uranus',
    radiusKm: 788.4,
    visualRadius: 0.3,
    muKm3s2: 226.9,
    massKg: 3.4e21,
    soiRadiusKm: 3_600,
    semiMajorAxisKm: 435_910,
    visualOrbitRadius: 8.0,
    eccentricity: 0.0011,
    inclinationDeg: 0.34,
    lanDeg: 167.0,
    argPeriapsisDeg: 77.0,
    meanAnomalyEpochRad: 0.9,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 208.9,
    color: '#b5aca4',
    secondaryColor: '#7a7169',
    facts: {
      dayLength: '8.706 Earth days',
      orbitalPeriod: '8.706 Earth days',
      surfaceTemp: '70 K (-203 °C)',
      gravity: '0.379 m/s²',
      description: 'Largest Uranian moon, scarred by enormous fault canyons and impact basins.'
    }
  },
  {
    id: 'neptune',
    name: 'Neptune',
    type: 'planet',
    parentId: 'sun',
    radiusKm: 24_622,
    visualRadius: 3.45,
    muKm3s2: 6.836529e6,
    massKg: 1.02413e26,
    soiRadiusKm: 86_600_000,
    semiMajorAxisKm: 4_495_060_000,
    visualOrbitRadius: 278,
    eccentricity: 0.0113,
    inclinationDeg: 1.77,
    lanDeg: 131.78,
    argPeriapsisDeg: 273.18,
    meanAnomalyEpochRad: 4.47,
    axialTiltDeg: 28.32,
    rotationPeriodHours: 16.11,
    color: '#3b66f5',
    secondaryColor: '#1e3a9e',
    atmosphereColor: '#6690ff',
    atmosphereIntensity: 0.72,
    facts: {
      dayLength: '16h 06m 36s',
      orbitalPeriod: '164.8 Earth years',
      surfaceTemp: '72 K (-201 °C)',
      gravity: '11.15 m/s² (1.14 g)',
      description: 'Outermost ice giant swept by supersonic methane winds exceeding 2,100 km/h.'
    }
  },
  {
    id: 'triton',
    name: 'Triton',
    type: 'moon',
    parentId: 'neptune',
    radiusKm: 1_353.4,
    visualRadius: 0.4,
    muKm3s2: 1_427.6,
    massKg: 2.139e22,
    soiRadiusKm: 10_200,
    semiMajorAxisKm: 354_759,
    visualOrbitRadius: 7.4,
    eccentricity: 0.000016,
    inclinationDeg: 156.88,
    lanDeg: 177.6,
    argPeriapsisDeg: 66.1,
    meanAnomalyEpochRad: 3.1,
    axialTiltDeg: 0.0,
    rotationPeriodHours: -141.04,
    color: '#d9c5cc',
    secondaryColor: '#99828b',
    facts: {
      dayLength: '5.877 Earth days (retrograde)',
      orbitalPeriod: '5.877 Earth days (retrograde)',
      surfaceTemp: '38 K (-235 °C)',
      gravity: '0.779 m/s²',
      description: 'Captured Kuiper Belt object in a retrograde inclined orbit with nitrogen geysers.'
    }
  },
  {
    id: 'pluto',
    name: 'Pluto',
    type: 'dwarf_planet',
    parentId: 'sun',
    radiusKm: 1_188.3,
    visualRadius: 0.72,
    muKm3s2: 871.0,
    massKg: 1.303e22,
    soiRadiusKm: 5_900_000,
    semiMajorAxisKm: 5_906_380_000,
    visualOrbitRadius: 324,
    eccentricity: 0.2488,
    inclinationDeg: 17.16,
    lanDeg: 110.3,
    argPeriapsisDeg: 113.83,
    meanAnomalyEpochRad: 0.25,
    axialTiltDeg: 122.53,
    rotationPeriodHours: -153.29,
    color: '#d4bfa8',
    secondaryColor: '#7d5f47',
    facts: {
      dayLength: '6.387 Earth days (retrograde)',
      orbitalPeriod: '247.94 Earth years',
      surfaceTemp: '44 K (-229 °C)',
      gravity: '0.62 m/s² (0.063 g)',
      description: 'Largest Kuiper Belt dwarf planet featuring Tombaugh Regio nitrogen glaciers.'
    }
  },
  {
    id: 'charon',
    name: 'Charon',
    type: 'moon',
    parentId: 'pluto',
    radiusKm: 606.0,
    visualRadius: 0.34,
    muKm3s2: 105.8,
    massKg: 1.586e21,
    soiRadiusKm: 1_900,
    semiMajorAxisKm: 19_591,
    visualOrbitRadius: 2.3,
    eccentricity: 0.0002,
    inclinationDeg: 0.08,
    lanDeg: 223.0,
    argPeriapsisDeg: 0.0,
    meanAnomalyEpochRad: 3.14,
    axialTiltDeg: 0.0,
    rotationPeriodHours: 153.29,
    color: '#8f8984',
    secondaryColor: '#544e4a',
    facts: {
      dayLength: '6.387 Earth days (mutually locked)',
      orbitalPeriod: '6.387 Earth days',
      surfaceTemp: '53 K (-220 °C)',
      gravity: '0.288 m/s²',
      description: 'Half the diameter of Pluto, forming a mutually tidally locked binary system.'
    }
  }
];

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Piecewise-linear heliocentric radial scale (km -> scene units)
 */
const HELIO_SCALE_NODES: Array<[number, number]> = [
  [0, 0],
  [57_909_050, 24],
  [108_208_000, 38],
  [149_598_023, 62],
  [227_939_200, 88],
  [778_570_000, 138],
  [1_433_530_000, 186],
  [2_872_460_000, 232],
  [4_495_060_000, 278],
  [5_906_380_000, 324],
  [12_000_000_000, 460]
];

export function helioKmToVisualRadius(rKm: number): number {
  if (rKm <= 0) return 0;
  for (let i = 0; i < HELIO_SCALE_NODES.length - 1; i++) {
    const [r0, v0] = HELIO_SCALE_NODES[i];
    const [r1, v1] = HELIO_SCALE_NODES[i + 1];
    if (rKm <= r1) {
      const t = (rKm - r0) / (r1 - r0);
      return v0 + t * (v1 - v0);
    }
  }
  const [rLast, vLast] = HELIO_SCALE_NODES[HELIO_SCALE_NODES.length - 1];
  return vLast + ((rKm - rLast) / 1_000_000_000) * 20;
}

export function helioKmToVisualPos(posKm: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const r = posKm.length();
  if (r < 1e-3) return out.set(0, 0, 0);
  const vR = helioKmToVisualRadius(r);
  return out.copy(posKm).multiplyScalar(vR / r);
}

/**
 * Converts a planetocentric physical offset (km) into visual scene offset (units).
 * Guarantees exact surface contact at altitude = 0 (visualDist === parent.visualRadius)
 * and smooth logarithmic expansion from LEO out to cislunar/SOI distances.
 */
export function planetocentricKmToVisualOffset(
  relKm: THREE.Vector3,
  parent: CelestialBodyConfig,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const r = relKm.length();
  if (r < 1e-5) return out.set(0, 0, 0);

  const alt = Math.max(0, r - parent.radiusKm);
  const scaleKneeKm = Math.max(35, parent.radiusKm * 0.22);
  const visualDist =
    parent.visualRadius * (1 + 0.58 * Math.log1p(alt / scaleKneeKm));

  return out.copy(relKm).multiplyScalar(visualDist / r);
}

/**
 * Solves Kepler's Equation M = E - e * sin(E) via Newton-Raphson iteration
 */
function solveKeplerEquation(meanAnomalyRad: number, e: number): number {
  let M = meanAnomalyRad % (Math.PI * 2);
  if (M < 0) M += Math.PI * 2;
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 8; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    E -= f / fp;
  }
  return E;
}

/**
 * Computes heliocentric or planetocentric state vector from Keplerian elements
 * Note: Three.js uses Y-up (+X vernal equinox, +Y ecliptic north, +Z 90 deg prograde)
 */
function keplerianToCartesian(
  mu: number,
  a: number,
  e: number,
  incDeg: number,
  lanDeg: number,
  argPeDeg: number,
  meanAnomalyRad: number
): { pos: THREE.Vector3; vel: THREE.Vector3 } {
  if (a <= 0 || mu <= 0) {
    return { pos: new THREE.Vector3(), vel: new THREE.Vector3() };
  }

  const E = solveKeplerEquation(meanAnomalyRad, e);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusE2 = Math.sqrt(Math.max(0, 1 - e * e));

  // Orbital plane coordinates (x toward periapsis, y in orbital plane)
  const xOrb = a * (cosE - e);
  const yOrb = a * sqrtOneMinusE2 * sinE;

  const r = a * (1 - e * cosE);
  const vFactor = Math.sqrt(mu * a) / r;
  const vxOrb = -vFactor * sinE;
  const vyOrb = vFactor * sqrtOneMinusE2 * cosE;

  const inc = incDeg * DEG2RAD;
  const Omega = lanDeg * DEG2RAD;
  const omega = argPeDeg * DEG2RAD;

  const cosO = Math.cos(Omega);
  const sinO = Math.sin(Omega);
  const cosw = Math.cos(omega);
  const sinw = Math.sin(omega);
  const cosi = Math.cos(inc);
  const sini = Math.sin(inc);

  // Perifocal -> Ecliptic (standard astronomical X, Y_ecl, Z_ecl)
  const px = cosO * cosw - sinO * sinw * cosi;
  const py = sinO * cosw + cosO * sinw * cosi;
  const pz = sinw * sini;

  const qx = -cosO * sinw - sinO * cosw * cosi;
  const qy = -sinO * sinw + cosO * cosw * cosi;
  const qz = cosw * sini;

  const xEcl = px * xOrb + qx * yOrb;
  const yEcl = py * xOrb + qy * yOrb;
  const zEcl = pz * xOrb + qz * yOrb;

  const vxEcl = px * vxOrb + qx * vyOrb;
  const vyEcl = py * vxOrb + qy * vyOrb;
  const vzEcl = pz * vxOrb + qz * vyOrb;

  // Map astronomical ecliptic (X, Y_ecl, Z_ecl) -> Three.js Y-up (X, Z_ecl, -Y_ecl)
  return {
    pos: new THREE.Vector3(xEcl, zEcl, -yEcl),
    vel: new THREE.Vector3(vxEcl, vzEcl, -vyEcl)
  };
}

export class OrbitalEngine {
  public bodies: Map<CelestialId, CelestialState> = new Map();
  public orderedBodies: CelestialState[] = [];
  /** Elapsed simulation time in seconds since J2000 reference epoch */
  public simTimeSec = 0;
  /** Epoch Date corresponding to simTimeSec = 0 */
  public readonly epochDate = new Date('2026-06-15T12:00:00.000Z');

  // Reusable scratch vectors for zero-GC physics stepping
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();

  constructor() {
    for (const cfg of CELESTIAL_CONFIGS) {
      const state: CelestialState = {
        config: cfg,
        positionKm: new THREE.Vector3(),
        velocityKmS: new THREE.Vector3(),
        visualPosition: new THREE.Vector3(),
        rotationRad: 0
      };
      this.bodies.set(cfg.id, state);
      this.orderedBodies.push(state);
    }
    this.updateCelestialBodies(0);
  }

  public getSimulationDate(): Date {
    return new Date(this.epochDate.getTime() + this.simTimeSec * 1000);
  }

  /**
   * Updates all celestial bodies analytically (Keplerian 2-body relative to parent)
   * and computes visual scene positions.
   */
  public updateCelestialBodies(simTimeSec: number): void {
    this.simTimeSec = simTimeSec;

    // First pass: Sun and Planets (parentId === null or 'sun')
    for (const body of this.orderedBodies) {
      const cfg = body.config;
      if (cfg.rotationPeriodHours !== 0) {
        const omegaSpin = (Math.PI * 2) / (cfg.rotationPeriodHours * 3600);
        body.rotationRad = (omegaSpin * simTimeSec) % (Math.PI * 2);
      }

      if (cfg.parentId === null) {
        body.positionKm.set(0, 0, 0);
        body.velocityKmS.set(0, 0, 0);
        body.visualPosition.set(0, 0, 0);
      } else if (cfg.parentId === 'sun') {
        const sun = this.bodies.get('sun')!;
        const n = Math.sqrt(sun.config.muKm3s2 / Math.pow(cfg.semiMajorAxisKm, 3));
        const M = cfg.meanAnomalyEpochRad + n * simTimeSec;
        const { pos, vel } = keplerianToCartesian(
          sun.config.muKm3s2,
          cfg.semiMajorAxisKm,
          cfg.eccentricity,
          cfg.inclinationDeg,
          cfg.lanDeg,
          cfg.argPeriapsisDeg,
          M
        );
        body.positionKm.copy(pos);
        body.velocityKmS.copy(vel);
        helioKmToVisualPos(pos, body.visualPosition);
      }
    }

    // Second pass: Moons (parentId !== null && parentId !== 'sun')
    for (const body of this.orderedBodies) {
      const cfg = body.config;
      if (cfg.parentId && cfg.parentId !== 'sun') {
        const parent = this.bodies.get(cfg.parentId)!;
        const n = Math.sqrt(parent.config.muKm3s2 / Math.pow(cfg.semiMajorAxisKm, 3));
        const M = cfg.meanAnomalyEpochRad + n * simTimeSec;
        const { pos, vel } = keplerianToCartesian(
          parent.config.muKm3s2,
          cfg.semiMajorAxisKm,
          cfg.eccentricity,
          cfg.inclinationDeg,
          cfg.lanDeg,
          cfg.argPeriapsisDeg,
          M
        );
        body.positionKm.copy(parent.positionKm).add(pos);
        body.velocityKmS.copy(parent.velocityKmS).add(vel);

        // Visual position of moon around parent
        const dir = pos.clone().normalize();
        const rRatio = pos.length() / cfg.semiMajorAxisKm;
        body.visualPosition
          .copy(parent.visualPosition)
          .addScaledVector(dir, cfg.visualOrbitRadius * rRatio);
      }
    }
  }

  /**
   * Computes the LEO Space Station's physical and visual state orbiting Earth
   * at ~408 km altitude and 51.6 deg inclination.
   */
  public getStationState(simTimeSec: number): {
    positionKm: THREE.Vector3;
    velocityKmS: THREE.Vector3;
    visualPosition: THREE.Vector3;
    progradeDir: THREE.Vector3;
    radialOutDir: THREE.Vector3;
    normalDir: THREE.Vector3;
  } {
    const earth = this.bodies.get('earth')!;
    const aKm = earth.config.radiusKm + 408; // 6,779 km
    const e = 0.0004;
    const incDeg = 51.6;
    const lanDeg = 42.0 + (simTimeSec / 86400) * -4.8; // Nodal precession
    const argPeDeg = 18.0;
    const n = Math.sqrt(earth.config.muKm3s2 / Math.pow(aKm, 3));
    const M = 0.65 + n * simTimeSec;

    const { pos, vel } = keplerianToCartesian(
      earth.config.muKm3s2,
      aKm,
      e,
      incDeg,
      lanDeg,
      argPeDeg,
      M
    );

    const positionKm = earth.positionKm.clone().add(pos);
    const velocityKmS = earth.velocityKmS.clone().add(vel);
    const visualOffset = planetocentricKmToVisualOffset(pos, earth.config);
    const visualPosition = earth.visualPosition.clone().add(visualOffset);

    const progradeDir = vel.clone().normalize();
    const radialOutDir = pos.clone().normalize();
    const normalDir = new THREE.Vector3().crossVectors(radialOutDir, progradeDir).normalize();

    return {
      positionKm,
      velocityKmS,
      visualPosition,
      progradeDir,
      radialOutDir,
      normalDir
    };
  }

  /**
   * Accurate spherical surface collision radius (km) scaled proportionally to body size
   * so both gas giants and small irregular moons (Phobos/Deimos) have clean surface contact.
   */
  public getSurfaceCollisionRadiusKm(cfg: CelestialBodyConfig): number {
    const clearanceKm = Math.min(2.0, Math.max(0.05, cfg.radiusKm * 0.0008));
    return cfg.radiusKm + clearanceKm;
  }

  /**
   * Converts any heliocentric position (km) to continuous Three.js scene coordinates.
   * Blends moon SOIs smoothly into their parent planet's frame, and planet SOIs into
   * heliocentric space, preventing sudden coordinate jumps during flybys and transfers.
   */
  public physicalKmToVisual(posKm: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
    const dominant = this.findDominantSOI(posKm);
    if (dominant.config.id === 'sun') {
      return helioKmToVisualPos(posKm, out);
    }

    const relKm = this.tmpVecA.subVectors(posKm, dominant.positionKm);
    const distKm = relKm.length();
    const soiKm = dominant.config.soiRadiusKm;

    const localOffset = planetocentricKmToVisualOffset(relKm, dominant.config, this.tmpVecB);
    const localVisual = this.tmpVecC.copy(dominant.visualPosition).add(localOffset);

    // Smoothly blend in the outer 25% of the current SOI
    const blendStart = soiKm * 0.75;
    if (distKm <= blendStart) {
      return out.copy(localVisual);
    }

    const t = Math.min(1, Math.max(0, (distKm - blendStart) / (soiKm - blendStart)));
    const smoothT = t * t * (3 - 2 * t);

    // If orbiting a moon, blend into its parent planet's visual frame; otherwise blend into heliocentric space
    const parentId = dominant.config.parentId;
    if (parentId && parentId !== 'sun') {
      const parent = this.bodies.get(parentId)!;
      const parentRelKm = posKm.clone().sub(parent.positionKm);
      const parentOffset = planetocentricKmToVisualOffset(parentRelKm, parent.config, out);
      out.add(parent.visualPosition);
      return out.lerpVectors(localVisual, out.clone(), smoothT);
    }

    const helioVisual = helioKmToVisualPos(posKm, out);
    return out.lerpVectors(localVisual, helioVisual, smoothT);
  }

  /**
   * Determines the smallest Sphere of Influence (SOI) containing a given position in km.
   */
  public findDominantSOI(posKm: THREE.Vector3): CelestialState {
    let bestBody = this.bodies.get('sun')!;
    let smallestSoi = bestBody.config.soiRadiusKm;

    for (const body of this.orderedBodies) {
      if (body.config.id === 'sun') continue;
      const d = posKm.distanceTo(body.positionKm);
      if (d <= body.config.soiRadiusKm && body.config.soiRadiusKm < smallestSoi) {
        smallestSoi = body.config.soiRadiusKm;
        bestBody = body;
      }
    }
    return bestBody;
  }

  /**
   * N-Body Gravitational Acceleration (km/s^2) at position `posKm`
   */
  public computeGravityAccelerationKmS2(
    posKm: THREE.Vector3,
    out = new THREE.Vector3()
  ): THREE.Vector3 {
    out.set(0, 0, 0);
    for (const body of this.orderedBodies) {
      const mu = body.config.muKm3s2;
      if (mu <= 0) continue;
      const dx = body.positionKm.x - posKm.x;
      const dy = body.positionKm.y - posKm.y;
      const dz = body.positionKm.z - posKm.z;
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 < 1.0) continue;
      const r = Math.sqrt(r2);
      const factor = mu / (r2 * r);
      out.x += dx * factor;
      out.y += dy * factor;
      out.z += dz * factor;
    }
    return out;
  }

  /**
   * Computes remaining delta-v via the Tsiolkovsky Rocket Equation:
   * delta_v = Isp * g0 * ln(m0 / mf)
   */
  public computeRemainingDeltaVMs(shuttle: ShuttleState): number {
    const m0 = shuttle.dryMassKg + Math.max(0, shuttle.propellantKg);
    const mf = shuttle.dryMassKg;
    if (m0 <= mf || mf <= 0) return 0;
    return shuttle.ispSec * G0_MS2 * Math.log(m0 / mf);
  }

  /**
   * Advances an active spacecraft by `dtSec` using 4th-order Runge-Kutta (RK4) integration,
   * Tsiolkovsky propellant depletion, 6-DOF RCS attitude dynamics, and SAS control.
   */
  public stepShuttleRK4(
    shuttle: ShuttleState,
    dtSec: number,
    manualTorqueInput: THREE.Vector3,
    targetBodyId: CelestialId | null
  ): void {
    if (dtSec <= 0) return;

    // 1. Update attitude (6-DOF RCS + SAS)
    this.updateShuttleAttitude(shuttle, dtSec, manualTorqueInput, targetBodyId);

    // 2. Compute thrust acceleration in km/s^2 & propellant consumption
    const forwardDir = new THREE.Vector3(0, 0, 1).applyQuaternion(shuttle.quaternion).normalize();
    let thrustAccelKmS2 = new THREE.Vector3(0, 0, 0);

    if (shuttle.throttle > 0.001 && shuttle.propellantKg > 0.01) {
      const thrustN = shuttle.maxThrustN * shuttle.throttle;
      const massFlowKgS = thrustN / (shuttle.ispSec * G0_MS2);
      const propUsed = Math.min(shuttle.propellantKg, massFlowKgS * dtSec);
      const effectiveThrottle = propUsed / Math.max(1e-9, massFlowKgS * dtSec);
      shuttle.propellantKg = Math.max(0, shuttle.propellantKg - propUsed);

      if (shuttle.propellantKg <= 0.01) {
        shuttle.throttle = 0;
      }

      const currentMassKg = shuttle.dryMassKg + shuttle.propellantKg;
      const accelMS2 = (thrustN * effectiveThrottle) / currentMassKg;
      const accelKmS2 = accelMS2 * 0.001;
      thrustAccelKmS2.copy(forwardDir).multiplyScalar(accelKmS2);
    }

    shuttle.remainingDeltaVMs = this.computeRemainingDeltaVMs(shuttle);

    // 3. 4th-Order Runge-Kutta (RK4) Integration for Position & Velocity
    const p0 = shuttle.positionKm.clone();
    const v0 = shuttle.velocityKmS.clone();

    const k1v = this.computeGravityAccelerationKmS2(p0, new THREE.Vector3()).add(thrustAccelKmS2);
    const k1p = v0.clone();

    const p2 = p0.clone().addScaledVector(k1p, 0.5 * dtSec);
    const v2 = v0.clone().addScaledVector(k1v, 0.5 * dtSec);
    const k2v = this.computeGravityAccelerationKmS2(p2, new THREE.Vector3()).add(thrustAccelKmS2);
    const k2p = v2;

    const p3 = p0.clone().addScaledVector(k2p, 0.5 * dtSec);
    const v3 = v0.clone().addScaledVector(k2v, 0.5 * dtSec);
    const k3v = this.computeGravityAccelerationKmS2(p3, new THREE.Vector3()).add(thrustAccelKmS2);
    const k3p = v3;

    const p4 = p0.clone().addScaledVector(k3p, dtSec);
    const v4 = v0.clone().addScaledVector(k3v, dtSec);
    const k4v = this.computeGravityAccelerationKmS2(p4, new THREE.Vector3()).add(thrustAccelKmS2);
    const k4p = v4;

    shuttle.positionKm
      .copy(p0)
      .addScaledVector(k1p, dtSec / 6)
      .addScaledVector(k2p, dtSec / 3)
      .addScaledVector(k3p, dtSec / 3)
      .addScaledVector(k4p, dtSec / 6);

    shuttle.velocityKmS
      .copy(v0)
      .addScaledVector(k1v, dtSec / 6)
      .addScaledVector(k2v, dtSec / 3)
      .addScaledVector(k3v, dtSec / 3)
      .addScaledVector(k4v, dtSec / 6);

    // Accurate spherical surface collision clamp
    const soi = this.findDominantSOI(shuttle.positionKm);
    const rel = shuttle.positionKm.clone().sub(soi.positionKm);
    const minR = this.getSurfaceCollisionRadiusKm(soi.config);
    if (rel.length() < minR) {
      rel.normalize().multiplyScalar(minR);
      shuttle.positionKm.copy(soi.positionKm).add(rel);
      const radialUnit = rel.clone().normalize();
      const relVel = shuttle.velocityKmS.clone().sub(soi.velocityKmS);
      const vn = relVel.dot(radialUnit);
      if (vn < 0) {
        shuttle.velocityKmS.addScaledVector(radialUnit, -vn);
      }
    }
  }

  /**
   * 6-DOF RCS Torque + SAS Attitude Hold Controller
   */
  private updateShuttleAttitude(
    shuttle: ShuttleState,
    dtSec: number,
    manualInput: THREE.Vector3,
    targetBodyId: CelestialId | null
  ): void {
    // Clamp attitude control timestep so high time warp doesn't overshoot angular velocity
    const ctrlDt = Math.min(dtSec, 0.1);
    const rcsAccel = 0.65; // rad/s^2 angular acceleration from RCS thrusters

    const hasManual = manualInput.lengthSq() > 0.001;
    shuttle.rcsFiring.pitchUp = manualInput.x > 0.1;
    shuttle.rcsFiring.pitchDown = manualInput.x < -0.1;
    shuttle.rcsFiring.yawLeft = manualInput.y > 0.1;
    shuttle.rcsFiring.yawRight = manualInput.y < -0.1;
    shuttle.rcsFiring.rollLeft = manualInput.z < -0.1;
    shuttle.rcsFiring.rollRight = manualInput.z > 0.1;

    if (hasManual) {
      shuttle.angularVelocity.addScaledVector(manualInput, rcsAccel * ctrlDt);
      shuttle.angularVelocity.clampLength(0, 1.4);
    } else if (shuttle.sasMode !== 'OFF') {
      const desiredForward = this.getSASReferenceVector(shuttle, shuttle.sasMode, targetBodyId);
      if (desiredForward) {
        const currentForward = new THREE.Vector3(0, 0, 1)
          .applyQuaternion(shuttle.quaternion)
          .normalize();
        const rotQuat = new THREE.Quaternion().setFromUnitVectors(currentForward, desiredForward);
        // Slerp smoothly toward SAS target vector while damping angular rates
        shuttle.quaternion.slerp(rotQuat.multiply(shuttle.quaternion), Math.min(1, ctrlDt * 4.5));
        shuttle.quaternion.normalize();
        shuttle.angularVelocity.multiplyScalar(Math.max(0, 1 - ctrlDt * 8.0));
      } else {
        // Stability assist rate damping
        shuttle.angularVelocity.multiplyScalar(Math.max(0, 1 - ctrlDt * 5.0));
      }
    } else {
      // Subtle space gyro damping when SAS is OFF
      shuttle.angularVelocity.multiplyScalar(Math.max(0, 1 - ctrlDt * 0.15));
    }

    if (shuttle.angularVelocity.lengthSq() > 1e-8) {
      const angle = shuttle.angularVelocity.length() * ctrlDt;
      const axis = shuttle.angularVelocity.clone().normalize();
      const deltaQ = new THREE.Quaternion().setFromAxisAngle(axis, angle);
      shuttle.quaternion.multiply(deltaQ).normalize();
    }
  }

  public getSASReferenceVector(
    shuttle: ShuttleState,
    mode: SASMode,
    targetBodyId: CelestialId | null
  ): THREE.Vector3 | null {
    const soi = this.findDominantSOI(shuttle.positionKm);
    const relPos = shuttle.positionKm.clone().sub(soi.positionKm);
    const relVel = shuttle.velocityKmS.clone().sub(soi.velocityKmS);

    if (relPos.lengthSq() < 1e-4 || relVel.lengthSq() < 1e-6) return null;

    const prograde = relVel.clone().normalize();
    const radialOut = relPos.clone().normalize();
    const normal = new THREE.Vector3().crossVectors(radialOut, prograde).normalize();

    switch (mode) {
      case 'PROGRADE':
        return prograde;
      case 'RETROGRADE':
        return prograde.clone().negate();
      case 'NORMAL':
        return normal;
      case 'ANTI_NORMAL':
        return normal.clone().negate();
      case 'RADIAL_OUT':
        return radialOut;
      case 'RADIAL_IN':
        return radialOut.clone().negate();
      case 'TARGET': {
        if (!targetBodyId) return null;
        const target = this.bodies.get(targetBodyId);
        if (!target) return null;
        const toTarget = target.positionKm.clone().sub(shuttle.positionKm);
        return toTarget.lengthSq() > 1 ? toTarget.normalize() : null;
      }
      case 'STABILITY':
      default:
        return null;
    }
  }

  /**
   * Computes classical Keplerian orbital elements relative to the dominant SOI body.
   */
  public computeKeplerianElements(posKm: THREE.Vector3, velKmS: THREE.Vector3): KeplerianElements {
    const soi = this.findDominantSOI(posKm);
    const mu = soi.config.muKm3s2;
    const rVec = posKm.clone().sub(soi.positionKm);
    const vVec = velKmS.clone().sub(soi.velocityKmS);

    const r = rVec.length();
    const v = vVec.length();
    const radialSpeedKmS = r > 0 ? rVec.dot(vVec) / r : 0;

    // Specific angular momentum h = r x v
    const hVec = new THREE.Vector3().crossVectors(rVec, vVec);
    const h = hVec.length();

    // Inclination relative to ecliptic (+Y up in Three.js)
    const inclinationDeg =
      h > 1e-6 ? Math.acos(THREE.MathUtils.clamp(hVec.y / h, -1, 1)) * RAD2DEG : 0;

    // Eccentricity vector e = ((v^2 - mu/r)*r - (r.v)*v) / mu
    const eVec = rVec
      .clone()
      .multiplyScalar(v * v - mu / r)
      .addScaledVector(vVec, -rVec.dot(vVec))
      .divideScalar(mu);
    const e = eVec.length();

    // Specific orbital energy
    const energy = (v * v) / 2 - mu / r;
    const isEscaping = energy >= 0 || e >= 1;

    const a = !isEscaping ? -mu / (2 * energy) : -mu / (2 * energy);
    const rp = a * (1 - e);
    const ra = !isEscaping ? a * (1 + e) : Infinity;

    const altitudeKm = Math.max(0, r - soi.config.radiusKm);
    const periapsisAltKm = rp - soi.config.radiusKm;
    const apoapsisAltKm = isEscaping ? Infinity : ra - soi.config.radiusKm;

    const periodSec = !isEscaping ? 2 * Math.PI * Math.sqrt(Math.pow(a, 3) / mu) : Infinity;

    // True anomaly & time to Apoapsis / Periapsis
    let timeToPe = 0;
    let timeToAp = 0;
    if (!isEscaping && e > 1e-5 && periodSec < Infinity) {
      const cosNu = THREE.MathUtils.clamp(eVec.dot(rVec) / (e * r), -1, 1);
      let nu = Math.acos(cosNu);
      if (rVec.dot(vVec) < 0) nu = 2 * Math.PI - nu;

      const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
      let M = E - e * Math.sin(E);
      if (M < 0) M += 2 * Math.PI;
      const n = (2 * Math.PI) / periodSec;

      timeToPe = (2 * Math.PI - M) / n;
      timeToAp = M < Math.PI ? (Math.PI - M) / n : (3 * Math.PI - M) / n;
    }

    return {
      soiBodyId: soi.config.id,
      soiBodyName: soi.config.name,
      altitudeKm,
      orbitalSpeedKmS: v,
      radialSpeedKmS,
      semiMajorAxisKm: a,
      eccentricity: e,
      inclinationDeg,
      apoapsisAltKm,
      periapsisAltKm,
      orbitalPeriodSec: periodSec,
      timeToApoapsisSec: timeToAp,
      timeToPeriapsisSec: timeToPe,
      isEscaping
    };
  }

  /**
   * Propagates a live 3D trajectory spline ahead of the spacecraft, detecting
   * SOI transitions and closest approach to the active navigation target.
   */
  public predictTrajectory(
    shuttle: ShuttleState,
    targetBodyId: CelestialId | null,
    steps = 140
  ): TrajectoryPrediction {
    const elements = shuttle.elements;
    const startSoi = this.findDominantSOI(shuttle.positionKm);

    // Choose adaptive timestep covering ~1.15 orbital periods (or interplanetary arc)
    let totalHorizonSec =
      elements.orbitalPeriodSec < Infinity && elements.orbitalPeriodSec > 60
        ? Math.min(elements.orbitalPeriodSec * 1.15, 86400 * 120)
        : 86400 * 35;

    if (targetBodyId && targetBodyId !== startSoi.config.id) {
      const target = this.bodies.get(targetBodyId);
      if (target) {
        const dist = shuttle.positionKm.distanceTo(target.positionKm);
        const speed = Math.max(2.0, shuttle.velocityKmS.length());
        totalHorizonSec = Math.max(totalHorizonSec, Math.min((dist / speed) * 1.4, 86400 * 320));
      }
    }

    const dt = totalHorizonSec / steps;
    const p = shuttle.positionKm.clone();
    const v = shuttle.velocityKmS.clone();
    const points: THREE.Vector3[] = [this.physicalKmToVisual(p, new THREE.Vector3())];

    let soiTransitionPoint: THREE.Vector3 | null = null;
    let soiTransitionBody: string | null = null;
    let closestApproachPoint: THREE.Vector3 | null = null;
    let closestApproachDistanceKm: number | null = null;
    let closestApproachTimeSec: number | null = null;

    const targetBody = targetBodyId ? this.bodies.get(targetBodyId) ?? null : null;

    for (let i = 1; i <= steps; i++) {
      // Midpoint RK2 step for fast, accurate trajectory spline
      const a1 = this.computeGravityAccelerationKmS2(p, this.tmpVecA);
      const pMid = this.tmpVecB.copy(p).addScaledVector(v, 0.5 * dt);
      const vMid = this.tmpVecC.copy(v).addScaledVector(a1, 0.5 * dt);
      const a2 = this.computeGravityAccelerationKmS2(pMid, new THREE.Vector3());

      p.addScaledVector(vMid, dt);
      v.addScaledVector(a2, dt);

      const visPt = this.physicalKmToVisual(p, new THREE.Vector3());
      points.push(visPt);

      const currentSoi = this.findDominantSOI(p);
      if (!soiTransitionPoint && currentSoi.config.id !== startSoi.config.id) {
        soiTransitionPoint = visPt.clone();
        soiTransitionBody = currentSoi.config.name;
      }

      if (targetBody) {
        // Approximate target future position along its orbit
        const tFuture = this.simTimeSec + i * dt;
        const targetFuturePos = this.estimateBodyPositionAt(targetBody.config.id, tFuture);
        const dKm = p.distanceTo(targetFuturePos);
        if (closestApproachDistanceKm === null || dKm < closestApproachDistanceKm) {
          closestApproachDistanceKm = dKm;
          closestApproachPoint = visPt.clone();
          closestApproachTimeSec = i * dt;
        }
      }

      // Stop if trajectory impacts dominant body surface
      if (p.distanceTo(currentSoi.positionKm) < currentSoi.config.radiusKm) {
        break;
      }
    }

    return {
      points,
      soiTransitionPoint,
      soiTransitionBody,
      closestApproachPoint,
      closestApproachDistanceKm,
      closestApproachTimeSec
    };
  }

  public estimateBodyPositionAt(bodyId: CelestialId, futureTimeSec: number): THREE.Vector3 {
    const state = this.bodies.get(bodyId);
    if (!state) return new THREE.Vector3();
    const cfg = state.config;
    if (cfg.parentId === null) return new THREE.Vector3();

    const parent = this.bodies.get(cfg.parentId)!;
    const parentPos =
      cfg.parentId === 'sun'
        ? new THREE.Vector3()
        : this.estimateBodyPositionAt(cfg.parentId, futureTimeSec);

    const n = Math.sqrt(parent.config.muKm3s2 / Math.pow(cfg.semiMajorAxisKm, 3));
    const M = cfg.meanAnomalyEpochRad + n * futureTimeSec;
    const { pos } = keplerianToCartesian(
      parent.config.muKm3s2,
      cfg.semiMajorAxisKm,
      cfg.eccentricity,
      cfg.inclinationDeg,
      cfg.lanDeg,
      cfg.argPeriapsisDeg,
      M
    );
    return parentPos.add(pos);
  }

  /**
   * Computes a Hohmann Transfer window & delta-v budget from the shuttle's current orbit
   * to a selected target planet or moon.
   */
  public computeHohmannPlan(
    shuttle: ShuttleState,
    targetId: CelestialId,
    existingPlan?: HohmannTransferPlan | null
  ): HohmannTransferPlan | null {
    const target = this.bodies.get(targetId);
    if (!target || targetId === 'sun') return null;

    const soi = this.findDominantSOI(shuttle.positionKm);

    // Case A: Target is a moon of the shuttle's current SOI planet (e.g., Earth LEO -> Moon)
    if (target.config.parentId === soi.config.id) {
      const mu = soi.config.muKm3s2;
      const r1 = shuttle.positionKm.distanceTo(soi.positionKm);
      const r2 = target.config.semiMajorAxisKm;
      const aTrans = 0.5 * (r1 + r2);

      const v1 = Math.sqrt(mu / r1);
      const vTrans1 = Math.sqrt(mu * (2 / r1 - 1 / aTrans));
      const dv1KmS = Math.abs(vTrans1 - v1);

      const v2 = Math.sqrt(mu / r2);
      const vTrans2 = Math.sqrt(mu * (2 / r2 - 1 / aTrans));
      const dv2KmS = Math.abs(v2 - vTrans2);

      const transferTimeSec = Math.PI * Math.sqrt(Math.pow(aTrans, 3) / mu);
      const nTarget = Math.sqrt(mu / Math.pow(r2, 3));
      const requiredPhaseDeg = 180 - nTarget * transferTimeSec * RAD2DEG;

      const rShuttleVec = shuttle.positionKm.clone().sub(soi.positionKm);
      const rTargetVec = target.positionKm.clone().sub(soi.positionKm);
      const currentPhaseDeg = this.signedAngleXZDeg(rShuttleVec, rTargetVec);
      const angleDiff = ((requiredPhaseDeg - currentPhaseDeg + 540) % 360) - 180;
      const nShuttle = Math.sqrt(mu / Math.pow(r1, 3));
      const relRateDegS = Math.abs((nShuttle - nTarget) * RAD2DEG);
      const timeToWindowSec = relRateDegS > 1e-6 ? Math.abs(angleDiff) / relRateDegS : 0;

      return {
        targetBodyId: targetId,
        targetBodyName: target.config.name,
        departureDeltaVMs: dv1KmS * 1000,
        captureDeltaVMs: dv2KmS * 1000,
        totalDeltaVMs: (dv1KmS + dv2KmS) * 1000,
        transferTimeSec,
        phaseAngleRequiredDeg: ((requiredPhaseDeg % 360) + 360) % 360,
        currentPhaseAngleDeg: ((currentPhaseDeg % 360) + 360) % 360,
        timeToWindowSec,
        status: existingPlan?.status ?? 'IDLE'
      };
    }

    // Case B: Interplanetary Hohmann transfer around the Sun (e.g., Earth -> Mars/Jupiter)
    const sun = this.bodies.get('sun')!;
    const muSun = sun.config.muKm3s2;
    const departurePlanet = soi.config.id === 'sun' ? null : soi;
    const targetPlanet =
      target.config.parentId === 'sun'
        ? target
        : target.config.parentId
          ? this.bodies.get(target.config.parentId)!
          : target;

    const r1 = departurePlanet ? departurePlanet.config.semiMajorAxisKm : shuttle.positionKm.length();
    const r2 = targetPlanet.config.semiMajorAxisKm;
    const aTrans = 0.5 * (r1 + r2);

    const vEarth = Math.sqrt(muSun / r1);
    const vHelioDep = Math.sqrt(muSun * (2 / r1 - 1 / aTrans));
    const vInfDep = Math.abs(vHelioDep - vEarth);

    // Hyperbolic excess ejection delta-v from LEO
    let dv1KmS = vInfDep;
    if (departurePlanet) {
      const rPark = shuttle.positionKm.distanceTo(departurePlanet.positionKm);
      const muP = departurePlanet.config.muKm3s2;
      const vPark = Math.sqrt(muP / rPark);
      const vHyp = Math.sqrt(vInfDep * vInfDep + (2 * muP) / rPark);
      dv1KmS = Math.abs(vHyp - vPark);
    }

    const vTarget = Math.sqrt(muSun / r2);
    const vHelioArr = Math.sqrt(muSun * (2 / r2 - 1 / aTrans));
    const vInfArr = Math.abs(vTarget - vHelioArr);

    // Capture burn into low target orbit (2x target radius)
    const rCap = targetPlanet.config.radiusKm * 2.0;
    const muT = targetPlanet.config.muKm3s2;
    const vCircCap = Math.sqrt(muT / rCap);
    const vHypCap = Math.sqrt(vInfArr * vInfArr + (2 * muT) / rCap);
    const dv2KmS = Math.abs(vHypCap - vCircCap);

    const transferTimeSec = Math.PI * Math.sqrt(Math.pow(aTrans, 3) / muSun);
    const nTarget = Math.sqrt(muSun / Math.pow(r2, 3));
    const requiredPhaseDeg = 180 - nTarget * transferTimeSec * RAD2DEG;

    const depVec = departurePlanet ? departurePlanet.positionKm : shuttle.positionKm;
    const currentPhaseDeg = this.signedAngleXZDeg(depVec, targetPlanet.positionKm);
    const angleDiff = ((requiredPhaseDeg - currentPhaseDeg + 540) % 360) - 180;
    const nDep = Math.sqrt(muSun / Math.pow(r1, 3));
    const relRateDegS = Math.abs((nDep - nTarget) * RAD2DEG);
    const timeToWindowSec = relRateDegS > 1e-9 ? Math.abs(angleDiff) / relRateDegS : 0;

    return {
      targetBodyId: targetId,
      targetBodyName: target.config.name,
      departureDeltaVMs: dv1KmS * 1000,
      captureDeltaVMs: dv2KmS * 1000,
      totalDeltaVMs: (dv1KmS + dv2KmS) * 1000,
      transferTimeSec,
      phaseAngleRequiredDeg: ((requiredPhaseDeg % 360) + 360) % 360,
      currentPhaseAngleDeg: ((currentPhaseDeg % 360) + 360) % 360,
      timeToWindowSec,
      status: existingPlan?.status ?? 'IDLE'
    };
  }

  /**
   * Executes closed-loop Autopilot guidance for an active Hohmann Transfer plan.
   */
  public stepTransferAutopilot(
    shuttle: ShuttleState,
    plan: HohmannTransferPlan,
    dtSec: number
  ): HohmannTransferPlan {
    if (plan.status === 'IDLE' || plan.status === 'COMPLETE') return plan;

    const updated = this.computeHohmannPlan(shuttle, plan.targetBodyId, plan);
    if (!updated) return plan;

    const target = this.bodies.get(plan.targetBodyId)!;
    const soi = this.findDominantSOI(shuttle.positionKm);
    const distToTarget = shuttle.positionKm.distanceTo(target.positionKm);

    if (updated.status === 'WAITING_WINDOW') {
      shuttle.sasMode = 'PROGRADE';
      shuttle.throttle = 0;
      const phaseErr = Math.abs(
        ((updated.phaseAngleRequiredDeg - updated.currentPhaseAngleDeg + 540) % 360) - 180
      );
      if (phaseErr < 6.0 || updated.timeToWindowSec < 120) {
        updated.status = 'DEPARTURE_BURN';
      }
    } else if (updated.status === 'DEPARTURE_BURN') {
      // Burn prograde (or outward if interplanetary) until apoapsis reaches target orbit
      const isSameParent = target.config.parentId === soi.config.id;
      shuttle.sasMode = isSameParent ? 'PROGRADE' : 'TARGET';
      shuttle.throttle = 1.0;

      if (isSameParent) {
        const targetAlt = target.config.semiMajorAxisKm - soi.config.radiusKm;
        if (shuttle.elements.apoapsisAltKm >= targetAlt * 0.96 || shuttle.elements.isEscaping) {
          shuttle.throttle = 0;
          updated.status = 'COASTING';
        }
      } else {
        // Interplanetary ejection: burn until heliocentric apoapsis reaches target semi-major axis
        const sun = this.bodies.get('sun')!;
        const rHelio = shuttle.positionKm.length();
        const vHelio = shuttle.velocityKmS.length();
        const energy = (vHelio * vHelio) / 2 - sun.config.muKm3s2 / rHelio;
        const aHelio = energy < 0 ? -sun.config.muKm3s2 / (2 * energy) : Infinity;
        if (aHelio >= 0.5 * (rHelio + target.config.semiMajorAxisKm) * 0.97) {
          shuttle.throttle = 0;
          updated.status = 'COASTING';
        }
      }
    } else if (updated.status === 'COASTING') {
      shuttle.throttle = 0;
      // Mid-course trajectory correction if drifting far from target
      if (distToTarget < target.config.soiRadiusKm * 1.15) {
        updated.status = 'CAPTURE_BURN';
      } else if (shuttle.prediction.closestApproachDistanceKm !== null) {
        if (shuttle.prediction.closestApproachDistanceKm > target.config.soiRadiusKm * 1.8) {
          shuttle.sasMode = 'TARGET';
          shuttle.throttle = 0.25;
        } else {
          shuttle.sasMode = 'PROGRADE';
        }
      }
    } else if (updated.status === 'CAPTURE_BURN') {
      shuttle.sasMode = 'RETROGRADE';
      if (soi.config.id === target.config.id && !shuttle.elements.isEscaping) {
        if (shuttle.elements.eccentricity < 0.25) {
          shuttle.throttle = 0;
          shuttle.sasMode = 'STABILITY';
          updated.status = 'COMPLETE';
          return updated;
        }
      }
      shuttle.throttle = dtSec > 0 ? 0.85 : 0;
    }

    return updated;
  }

  private signedAngleXZDeg(a: THREE.Vector3, b: THREE.Vector3): number {
    const angleA = Math.atan2(-a.z, a.x);
    const angleB = Math.atan2(-b.z, b.x);
    let diff = (angleB - angleA) * RAD2DEG;
    while (diff < 0) diff += 360;
    while (diff >= 360) diff -= 360;
    return diff;
  }

  public createInitialShuttleState(
    id: ShuttleId,
    name: string,
    callsign: string,
    bayId: 'BAY_A' | 'BAY_B' | 'BAY_C',
    operational: boolean,
    maintenanceNote?: string
  ): ShuttleState {
    const station = this.getStationState(0);
    const shuttle: ShuttleState = {
      id,
      name,
      callsign,
      bayId,
      operational,
      maintenanceNote,
      docked: true,
      undockingTimerSec: 0,
      positionKm: station.positionKm.clone(),
      velocityKmS: station.velocityKmS.clone(),
      quaternion: new THREE.Quaternion(),
      angularVelocity: new THREE.Vector3(),
      throttle: 0,
      dryMassKg: 78_000,
      propellantKg: operational ? 210_000 : 12_000,
      maxPropellantKg: 210_000,
      ispSec: 455, // RS-25 SSME vacuum specific impulse
      maxThrustN: 6_800_000, // 3x RS-25 cluster
      remainingDeltaVMs: 0,
      sasMode: 'STABILITY',
      rcsFiring: {
        pitchUp: false,
        pitchDown: false,
        yawLeft: false,
        yawRight: false,
        rollLeft: false,
        rollRight: false,
        translateSep: false
      },
      elements: this.computeKeplerianElements(station.positionKm, station.velocityKmS),
      prediction: {
        points: [],
        soiTransitionPoint: null,
        soiTransitionBody: null,
        closestApproachPoint: null,
        closestApproachDistanceKm: null,
        closestApproachTimeSec: null
      }
    };

    shuttle.remainingDeltaVMs = this.computeRemainingDeltaVMs(shuttle);
    return shuttle;
  }
}