import * as THREE from 'three';

export type CelestialId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'moon'
  | 'mars'
  | 'phobos'
  | 'deimos'
  | 'jupiter'
  | 'io'
  | 'europa'
  | 'ganymede'
  | 'callisto'
  | 'saturn'
  | 'titan'
  | 'enceladus'
  | 'uranus'
  | 'titania'
  | 'neptune'
  | 'triton'
  | 'pluto'
  | 'charon';

export type ShuttleId = 'shuttle_a' | 'shuttle_b' | 'shuttle_c';

export type CameraMode =
  | 'solar_overview'
  | 'station_hangar'
  | 'shuttle_chase'
  | 'shuttle_cockpit'
  | 'eva_astronaut'
  | 'planet_inspect';

export type SASMode =
  | 'OFF'
  | 'STABILITY'
  | 'PROGRADE'
  | 'RETROGRADE'
  | 'NORMAL'
  | 'ANTI_NORMAL'
  | 'RADIAL_IN'
  | 'RADIAL_OUT'
  | 'TARGET';

export type TimeWarpFactor = 1 | 10 | 100 | 1000 | 10000 | 100000;

export interface CelestialBodyConfig {
  id: CelestialId;
  name: string;
  type: 'star' | 'planet' | 'dwarf_planet' | 'moon';
  parentId: CelestialId | null;
  /** Physical radius in km */
  radiusKm: number;
  /** Visual radius in simulation scene units */
  visualRadius: number;
  /** Standard gravitational parameter mu = GM in km^3/s^2 */
  muKm3s2: number;
  /** Mass in kg */
  massKg: number;
  /** Sphere of Influence radius in km */
  soiRadiusKm: number;
  /** Semi-major axis around parent in km */
  semiMajorAxisKm: number;
  /** Scaled visual orbital semi-major axis in scene units */
  visualOrbitRadius: number;
  /** Orbital eccentricity (0..1) */
  eccentricity: number;
  /** Orbital inclination in degrees */
  inclinationDeg: number;
  /** Longitude of ascending node in degrees */
  lanDeg: number;
  /** Argument of periapsis in degrees */
  argPeriapsisDeg: number;
  /** Initial mean anomaly at J2000 epoch in radians */
  meanAnomalyEpochRad: number;
  /** Axial tilt (obliquity) in degrees */
  axialTiltDeg: number;
  /** Sidereal rotation period in hours (negative = retrograde) */
  rotationPeriodHours: number;
  /** Primary surface albedo color */
  color: string;
  /** Secondary terrain/cloud color */
  secondaryColor: string;
  /** Atmosphere Fresnel tint, if present */
  atmosphereColor?: string;
  atmosphereIntensity?: number;
  /** Ring configuration for Saturn & Uranus */
  rings?: {
    innerRadiusMult: number;
    outerRadiusMult: number;
    colorInner: string;
    colorOuter: string;
    opacity: number;
  };
  /** Irregular asteroid-like tri-axial deformation (Phobos, Deimos) */
  irregularScale?: [number, number, number];
  /** Telemetry facts shown on inspection card */
  facts: {
    dayLength: string;
    orbitalPeriod: string;
    surfaceTemp: string;
    gravity: string;
    description: string;
  };
}

export interface CelestialState {
  config: CelestialBodyConfig;
  /** Position in heliocentric physical km */
  positionKm: THREE.Vector3;
  /** Velocity in heliocentric physical km/s */
  velocityKmS: THREE.Vector3;
  /** Position in compressed Three.js scene units */
  visualPosition: THREE.Vector3;
  /** Current axial spin angle in radians */
  rotationRad: number;
}

export interface KeplerianElements {
  soiBodyId: CelestialId;
  soiBodyName: string;
  altitudeKm: number;
  orbitalSpeedKmS: number;
  radialSpeedKmS: number;
  semiMajorAxisKm: number;
  eccentricity: number;
  inclinationDeg: number;
  apoapsisAltKm: number;
  periapsisAltKm: number;
  orbitalPeriodSec: number;
  timeToApoapsisSec: number;
  timeToPeriapsisSec: number;
  isEscaping: boolean;
}

export interface TrajectoryPrediction {
  /** Sampled future positions in scene units */
  points: THREE.Vector3[];
  /** Optional SOI transition marker in scene units */
  soiTransitionPoint: THREE.Vector3 | null;
  soiTransitionBody: string | null;
  /** Closest approach to active navigation target */
  closestApproachPoint: THREE.Vector3 | null;
  closestApproachDistanceKm: number | null;
  closestApproachTimeSec: number | null;
}

export interface HohmannTransferPlan {
  targetBodyId: CelestialId;
  targetBodyName: string;
  departureDeltaVMs: number;
  captureDeltaVMs: number;
  totalDeltaVMs: number;
  transferTimeSec: number;
  phaseAngleRequiredDeg: number;
  currentPhaseAngleDeg: number;
  timeToWindowSec: number;
  status: 'IDLE' | 'WAITING_WINDOW' | 'DEPARTURE_BURN' | 'COASTING' | 'CAPTURE_BURN' | 'COMPLETE';
}

export interface ShuttleState {
  id: ShuttleId;
  name: string;
  callsign: string;
  bayId: 'BAY_A' | 'BAY_B' | 'BAY_C';
  operational: boolean;
  maintenanceNote?: string;
  docked: boolean;
  undockingTimerSec: number;
  /** Heliocentric position in km */
  positionKm: THREE.Vector3;
  /** Heliocentric velocity in km/s */
  velocityKmS: THREE.Vector3;
  /** Orientation quaternion in world space (+Z forward, +Y dorsal) */
  quaternion: THREE.Quaternion;
  /** Body-frame angular velocity (rad/s) */
  angularVelocity: THREE.Vector3;
  /** Throttle 0..1 */
  throttle: number;
  /** Dry mass in kg */
  dryMassKg: number;
  /** Remaining propellant mass in kg */
  propellantKg: number;
  /** Maximum propellant capacity in kg */
  maxPropellantKg: number;
  /** Main engine specific impulse in seconds */
  ispSec: number;
  /** Maximum main engine thrust in Newtons */
  maxThrustN: number;
  /** Remaining delta-v computed via Tsiolkovsky rocket equation (m/s) */
  remainingDeltaVMs: number;
  /** Active SAS attitude hold mode */
  sasMode: SASMode;
  /** Active RCS firing flags for visual particle bursts */
  rcsFiring: {
    pitchUp: boolean;
    pitchDown: boolean;
    yawLeft: boolean;
    yawRight: boolean;
    rollLeft: boolean;
    rollRight: boolean;
    translateSep: boolean;
  };
  /** Live orbital elements relative to current dominant SOI */
  elements: KeplerianElements;
  /** Live 3D predicted trajectory */
  prediction: TrajectoryPrediction;
}