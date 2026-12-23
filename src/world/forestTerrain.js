import * as THREE from 'three';
import { createRng, range, fbm2D, fbm3D } from '../utils/noise.js';
import { createPixelForestMaterial } from '../art/forestMaterial.js';

/**
 * Deterministic elevation field shared by terrain, boulders, ferns, and background trunks
 * so all grounded flora and props root cleanly without per-object raycasts at build time.
 */
export function getForestGroundHeight(x, z) {
  // Shallow mossy valley hollow running beneath the crossing fallen logs
  const valleyDist = Math.hypot((x - 2.6) * 0.55, (z - 0.8) * 0.75);
  const valleyDip = -2.25 * Math.exp(-valleyDist * valleyDist * 0.022);

  // Gently rising left bank supporting the elevated roots of both fallen logs
  const leftBank = 2.6 * Math.exp(-Math.pow((x + 11.5) / 7.2, 2)) * Math.exp(-Math.pow((z - 0.5) / 14.0, 2));

  // Gently rising distant forest floor hills (creating layered depth ridges behind the clearing!)
  const backRidge = Math.max(0, (-z - 10.0) * 0.14);
  const sideBowl = Math.max(0, (Math.hypot(x, z) - 16.0) * 0.085);

  // Organic forest undulations
  const macro = (fbm2D(x * 0.055 + 3.2, z * 0.055 + 7.1, 4) - 0.5) * 2.8;
  const micro = (fbm2D(x * 0.22 + 12.0, z * 0.22 + 4.4, 3) - 0.5) * 0.55;

  return -1.15 + valleyDip + leftBank + backRidge + sideBowl + macro + micro;
}

/**
 * Builds the undulating mossy primordial forest floor, mossy boulders, and sunlit valley hollow.
 */
export function createForestTerrain(textures) {
  const group = new THREE.Group();
  group.name = 'PrimordialForestTerrain';
  const rng = createRng(5510);

  // 1. Sculpted terrain mesh
  const size = 128;
  const segs = 112;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  const colors = [];

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getForestGroundHeight(x, z);
    pos.setY(i, y);

    // Vertex color contrast: brighter sunlit moss pool in the lower-right hollow under the arch,
    // deeper shadow beneath the lower log so the foreground trunk silhouette separates cleanly.
    const gladeSun = Math.exp(-Math.pow((x - 4.6) / 4.2, 2) - Math.pow((z - 0.8) / 3.4, 2));
    const midMoss = fbm2D(x * 0.16 + 1.5, z * 0.16 + 8.8, 3);
    // Deep mossy shadow right under the lower fallen log
    const logShadow = Math.exp(-Math.pow((z - 3.6) / 2.6, 2) - Math.pow((x + 0.5) / 9.5, 2));

    let r = 0.44 + midMoss * 0.2 + gladeSun * 0.32 - logShadow * 0.16;
    let g = 0.56 + midMoss * 0.24 + gladeSun * 0.34 - logShadow * 0.16;
    let b = 0.44 + midMoss * 0.14 + gladeSun * 0.1 - logShadow * 0.09;

    colors.push(Math.max(0.16, r), Math.max(0.2, g), Math.max(0.18, b));
  }

  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const floorMat = createPixelForestMaterial({
    map: textures.floor,
    color: '#a6c09d',
    vertexColors: true,
    dappleStrength: 0.62,
    celSteps: 4.0,
    rimStrength: 0.04
  });

  const terrainMesh = new THREE.Mesh(geo, floorMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Sculpted Mossy Forest Boulders supporting the fallen trunks and framing the hollow
  const rockGeo = new THREE.IcosahedronGeometry(1.0, 2);
  const rPos = rockGeo.attributes.position;
  const rCols = [];
  for (let i = 0; i < rPos.count; i++) {
    let x = rPos.getX(i);
    let y = rPos.getY(i);
    let z = rPos.getZ(i);
    const n = fbm3D(x * 1.6 + 2.3, y * 1.6 + 5.7, z * 1.6 + 1.1, 3);
    const disp = 0.72 + n * 0.56;
    x *= disp * 1.25;
    y *= disp * 0.76;
    z *= disp * 1.1;
    rPos.setXYZ(i, x, y, z);

    // Cool damp undersides and muted mossy caps keep boulders subordinate to the hero logs
    const top = THREE.MathUtils.clamp((y + 0.15) * 1.6, 0, 1);
    const cr = THREE.MathUtils.lerp(0.24, 0.46, top);
    const cg = THREE.MathUtils.lerp(0.32, 0.64, top);
    const cb = THREE.MathUtils.lerp(0.34, 0.38, top);
    rCols.push(cr, cg, cb);
  }
  rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(rCols, 3));
  rockGeo.computeVertexNormals();

  const rockMat = createPixelForestMaterial({
    map: textures.moss,
    color: '#94ad88',
    vertexColors: true,
    dappleStrength: 0.52,
    celSteps: 4.0,
    rimStrength: 0.08
  });

  const boulderSpots = [
    // Supporting beneath the fallen trunks & edges of the sunlit hollow
    { x: -7.5, z: 4.4, sx: 2.3, sy: 1.4, sz: 1.9 },
    { x: -3.2, z: 5.2, sx: 1.6, sy: 0.95, sz: 1.5 },
    { x: 1.4, z: 4.9, sx: 1.4, sy: 0.85, sz: 1.2 },
    { x: 6.4, z: 4.5, sx: 1.8, sy: 1.1, sz: 1.6 },
    { x: -8.6, z: -2.4, sx: 2.8, sy: 1.85, sz: 2.4 },
    { x: -3.8, z: -3.6, sx: 1.9, sy: 1.2, sz: 1.7 },
    { x: 2.4, z: -2.8, sx: 1.5, sy: 0.95, sz: 1.4 },
    { x: 7.2, z: -0.6, sx: 2.1, sy: 1.25, sz: 1.8 },
    // Foreground mossy mound boulders for depth & parallax
    { x: -7.2, z: 9.8, sx: 2.7, sy: 1.6, sz: 2.1 },
    { x: 7.8, z: 9.4, sx: 2.5, sy: 1.5, sz: 2.0 },
    { x: -1.8, z: 11.4, sx: 1.9, sy: 0.95, sz: 1.5 },
    // Mid-distant boulders
    { x: -12.5, z: -9.0, sx: 3.1, sy: 2.0, sz: 2.6 },
    { x: 11.0, z: -8.5, sx: 2.9, sy: 1.8, sz: 2.4 },
    { x: 0.5, z: -10.2, sx: 2.2, sy: 1.3, sz: 1.8 }
  ];

  // Add extra organic scattered mossy stones across the clearing
  for (let i = 0; i < 24; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = range(rng, 6.5, 22.0);
    const sx = range(rng, 0.7, 2.2);
    boulderSpots.push({
      x: Math.cos(ang) * rad,
      z: Math.sin(ang) * rad,
      sx,
      sy: sx * range(rng, 0.45, 0.75),
      sz: sx * range(rng, 0.75, 1.15)
    });
  }

  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, boulderSpots.length);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  boulderSpots.forEach((b, idx) => {
    const gy = getForestGroundHeight(b.x, b.z);
    dummy.position.set(b.x, gy + b.sy * 0.22, b.z);
    dummy.rotation.set(range(rng, -0.18, 0.18), range(rng, 0, Math.PI * 2), range(rng, -0.18, 0.18));
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
    cTmp.set('#567452').lerp(new THREE.Color('#86a468'), range(rng, 0.0, 0.48));
    rockInst.setColorAt(idx, cTmp);
  });

  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  group.add(rockInst);
  group.userData.terrainMesh = terrainMesh;
  group.userData.boulderInst = rockInst;

  return group;
}
