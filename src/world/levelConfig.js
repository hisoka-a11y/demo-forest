import * as THREE from 'three';

/**
 * Centralized scene & level data for "林境 · 倒伏古木".
 * Keeping camera presets, lighting rigs, canopy light pools, and entity spawn coordinates
 * outside core shaders and bootstrap logic makes future scenes or tuning straightforward.
 */
export const LEVEL_CONFIG = {
  camera: {
    fov: 30,
    near: 0.5,
    far: 130,
    controls: {
      dampingFactor: 0.065,
      rotateSpeed: 0.65,
      panSpeed: 0.6,
      zoomSpeed: 0.8,
      minDistance: 2.1,
      maxDistance: 42.0,
      minPolarAngle: 0.32,
      maxPolarAngle: 1.38
    },
    panBounds: {
      minX: -16.0,
      maxX: 14.0,
      minY: -4.2,
      maxY: 9.2,
      minZ: -10.5,
      maxZ: 12.5
    },
    transitionDuration: 1.15,
    panSpeedUnitsPerSec: 5.5,
    followGameplay: {
      distance: 7.8,
      elevation: 0.48,
      azimuth: 0.28,
      focusRange: 8.4,
      transitionDuration: 0.9
    },
    presets: {
      overview: {
        pos: new THREE.Vector3(1.8, 15.2, 27.6),
        target: new THREE.Vector3(-0.1, 2.65, 0.3),
        focusRange: 8.4
      },
      macro: {
        pos: new THREE.Vector3(3.1, 9.6, 16.4),
        target: new THREE.Vector3(0.4, 4.15, -0.45),
        focusRange: 5.4
      },
      elevation: {
        pos: new THREE.Vector3(16.6, 10.2, 20.2),
        target: new THREE.Vector3(-0.3, 2.7, 0.5),
        focusRange: 8.6
      },
      aerial: {
        pos: new THREE.Vector3(-5.2, 25.8, 26.2),
        target: new THREE.Vector3(0.1, 2.2, 0.3),
        focusRange: 11.4
      }
    }
  },

  lighting: {
    sunDistance: 34,
    sunColor: '#fff0c0',
    sunIntensity: 2.65,
    shadow: {
      mapSize: 2048,
      near: 6,
      far: 75,
      left: -20,
      right: 20,
      top: 18,
      bottom: -16,
      bias: -0.0005,
      normalBias: 0.038
    },
    hemi: {
      skyColor: '#92d2a8',
      groundColor: '#223626',
      intensity: 1.25
    },
    bounceLights: {
      upper: { color: '#e8ffa8', intensity: 1.45, distance: 12.5, decay: 1.65, pos: [1.2, 6.45, -0.5] },
      lower: { color: '#dcf898', intensity: 0.95, distance: 8.8, decay: 1.75, pos: [-5.2, 4.1, 3.4] },
      hollow: { color: '#a6e46a', intensity: 1.15, distance: 11.0, decay: 1.8, pos: [4.8, 0.3, 1.0] }
    }
  },

  // World-space XZ sunlit canopy light pools passed into shared forest shader uniforms
  heroLightPools: [
    { x: 0.5, z: -0.5, falloff: 0.055, gain: 1.15 },
    { x: -4.4, z: 2.7, falloff: 0.09, gain: 0.98 },
    { x: 4.2, z: 0.8, falloff: 0.075, gain: 0.95 }
  ],

  atmosphere: {
    sporeCount: 260,
    tiltStrength: 0.38,
    baseHoursPerSec: 24 / 96 // 1.0x = 96s per full 24h cycle
  },

  playableBounds: {
    minX: -15.5,
    maxX: 13.5,
    minZ: -9.5,
    maxZ: 11.5
  },

  lucasHome: {
    logId: 'upper',
    t: 0.675,
    dTheta: -0.08,
    yaw: 0.15,
    scale: 0.72,
    variant: 'orange',
    action: 'idle'
  }
};
