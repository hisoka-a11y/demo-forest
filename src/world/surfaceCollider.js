import * as THREE from 'three';
import { MeshBVH, SAH } from 'three-mesh-bvh';
import { getForestGroundHeight } from './forestTerrain.js';

export const SURFACE_KINDS = Object.freeze({
  LOG: 0,
  MOSS: 1,
  GROUND: 2,
  BOULDER: 3,
  FUNGUS: 4
});

export const SURFACE_KIND_NAMES = ['log', 'moss', 'ground', 'boulder', 'fungus'];

/**
 * Extracts world-space positions, normals, and triangle indices from a Mesh or InstancedMesh
 * into flat collector buffers, tagging each triangle with a surface kind ID.
 */
function appendGeometryTriangles(collector, geometry, worldMatrix, kindId, boundsFilter = null) {
  const posAttr = geometry.attributes.position;
  if (!posAttr) return;

  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }
  const normAttr = geometry.attributes.normal;
  const indexAttr = geometry.index;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(worldMatrix);

  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMatrix);
    vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMatrix);
    vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMatrix);

    if (boundsFilter) {
      const cx = (vA.x + vB.x + vC.x) / 3;
      const cz = (vA.z + vB.z + vC.z) / 3;
      if (
        cx < boundsFilter.minX ||
        cx > boundsFilter.maxX ||
        cz < boundsFilter.minZ ||
        cz > boundsFilter.maxZ
      ) {
        continue;
      }
    }

    nA.fromBufferAttribute(normAttr, i0).applyMatrix3(normalMatrix).normalize();
    nB.fromBufferAttribute(normAttr, i1).applyMatrix3(normalMatrix).normalize();
    nC.fromBufferAttribute(normAttr, i2).applyMatrix3(normalMatrix).normalize();

    const base = collector.positions.length / 3;
    collector.positions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
    collector.normals.push(nA.x, nA.y, nA.z, nB.x, nB.y, nB.z, nC.x, nC.y, nC.z);
    collector.indices.push(base, base + 1, base + 2);
    collector.kinds.push(kindId);
  }
}

function appendObjectToCollector(collector, obj, kindId, boundsFilter = null) {
  if (!obj) return;
  obj.updateMatrixWorld(true);

  if (obj.isInstancedMesh) {
    const instMat = new THREE.Matrix4();
    const worldMat = new THREE.Matrix4();
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, instMat);
      worldMat.multiplyMatrices(obj.matrixWorld, instMat);
      appendGeometryTriangles(collector, obj.geometry, worldMat, kindId, boundsFilter);
    }
    return;
  }

  if (obj.isMesh && obj.geometry) {
    appendGeometryTriangles(collector, obj.geometry, obj.matrixWorld, kindId, boundsFilter);
  }
}

function buildTerrainProxyGeometry(bounds, segs = 72) {
  const pad = 4.0;
  const w = bounds.maxX - bounds.minX + pad * 2;
  const d = bounds.maxZ - bounds.minZ + pad * 2;
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cz = (bounds.minZ + bounds.maxZ) * 0.5;

  const geo = new THREE.PlaneGeometry(w, d, segs, segs);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const z = pos.getZ(i) + cz;
    pos.setXYZ(i, x, getForestGroundHeight(x, z), z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildBVHFromCollector(collector) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(collector.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(collector.normals, 3));
  geo.setIndex(collector.indices);

  const bvh = new MeshBVH(geo, { strategy: SAH, maxLeafTris: 8 });
  const kinds = new Uint8Array(collector.kinds);
  return { geo, bvh, kinds };
}

/**
 * Builds a fast world-space `MeshBVH` surface collision proxy covering all walkable
 * forest surfaces (fallen trunks, moss mantles, exposed roots, forest floor, mossy boulders,
 * and shelf fungi) while deliberately excluding thin vegetation (ferns, vines, splinters).
 */
export function createForestSurfaceCollider({
  fallenTrees,
  terrainGroup,
  fungiGroup,
  playableBounds
}) {
  const filterBounds = {
    minX: playableBounds.minX - 4.0,
    maxX: playableBounds.maxX + 4.0,
    minZ: playableBounds.minZ - 4.0,
    maxZ: playableBounds.maxZ + 4.0
  };

  // 1. Unified walkable BVH for Lucas (logs, moss, roots, ground, boulders, bracket shelves)
  const walkCollector = { positions: [], normals: [], indices: [], kinds: [] };
  // 2. Solid macro collider for camera spring-arm (logs, moss, ground, boulders — excludes small fungi)
  const camCollector = { positions: [], normals: [], indices: [], kinds: [] };

  const identity = new THREE.Matrix4();
  const terrainProxyGeo = buildTerrainProxyGeometry(playableBounds, 72);
  appendGeometryTriangles(walkCollector, terrainProxyGeo, identity, SURFACE_KINDS.GROUND);
  appendGeometryTriangles(camCollector, terrainProxyGeo, identity, SURFACE_KINDS.GROUND);
  terrainProxyGeo.dispose();

  const barkMeshes = fallenTrees.barkCollisionMeshes || fallenTrees.walkableMeshes || [];
  for (const m of barkMeshes) {
    appendObjectToCollector(walkCollector, m, SURFACE_KINDS.LOG);
    appendObjectToCollector(camCollector, m, SURFACE_KINDS.LOG);
  }

  const mossMeshes = fallenTrees.mossCollisionMeshes || [];
  for (const m of mossMeshes) {
    appendObjectToCollector(walkCollector, m, SURFACE_KINDS.MOSS);
    appendObjectToCollector(camCollector, m, SURFACE_KINDS.MOSS);
  }

  if (terrainGroup?.userData?.boulderInst) {
    appendObjectToCollector(walkCollector, terrainGroup.userData.boulderInst, SURFACE_KINDS.BOULDER, filterBounds);
    appendObjectToCollector(camCollector, terrainGroup.userData.boulderInst, SURFACE_KINDS.BOULDER, filterBounds);
  }

  if (fungiGroup?.userData?.bracketInst) {
    appendObjectToCollector(walkCollector, fungiGroup.userData.bracketInst, SURFACE_KINDS.FUNGUS, filterBounds);
  }

  const walkData = buildBVHFromCollector(walkCollector);
  const camData = buildBVHFromCollector(camCollector);

  // Scratch objects for zero-allocation queries
  const _ray = new THREE.Ray();
  const _segDir = new THREE.Vector3();
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vC = new THREE.Vector3();
  const _nA = new THREE.Vector3();
  const _nB = new THREE.Vector3();
  const _nC = new THREE.Vector3();
  const _faceN = new THREE.Vector3();
  const _cpTarget = { point: new THREE.Vector3(), distance: 0, faceIndex: -1 };

  function interpolateSmoothNormal(data, faceIndex, point, outNormal) {
    const pos = data.geo.attributes.position;
    const norm = data.geo.attributes.normal;
    const idx = data.geo.index;
    const i0 = idx.getX(faceIndex * 3);
    const i1 = idx.getX(faceIndex * 3 + 1);
    const i2 = idx.getX(faceIndex * 3 + 2);

    _vA.fromBufferAttribute(pos, i0);
    _vB.fromBufferAttribute(pos, i1);
    _vC.fromBufferAttribute(pos, i2);
    _nA.fromBufferAttribute(norm, i0);
    _nB.fromBufferAttribute(norm, i1);
    _nC.fromBufferAttribute(norm, i2);

    THREE.Triangle.getInterpolation(point, _vA, _vB, _vC, _nA, _nB, _nC, outNormal);
    if (outNormal.lengthSq() < 0.0001) {
      THREE.Triangle.getNormal(_vA, _vB, _vC, outNormal);
    } else {
      outNormal.normalize();
    }

    // Ensure interpolated vertex normal agrees with geometric outward face normal
    THREE.Triangle.getNormal(_vA, _vB, _vC, _faceN);
    if (_faceN.lengthSq() > 0.0001 && outNormal.dot(_faceN) < 0) {
      outNormal.copy(_faceN);
    }
    return outNormal;
  }

  function queryRaycast(data, origin, dir, maxDist, out) {
    _ray.origin.copy(origin);
    _ray.direction.copy(dir).normalize();
    const hit = data.bvh.raycastFirst(_ray, THREE.FrontSide);
    if (!hit || hit.distance > maxDist) return false;

    out.point.copy(hit.point);
    out.distance = hit.distance;
    out.faceIndex = hit.faceIndex;
    out.kind = data.kinds[hit.faceIndex] ?? SURFACE_KINDS.LOG;
    out.kindName = SURFACE_KIND_NAMES[out.kind] || 'log';
    interpolateSmoothNormal(data, hit.faceIndex, hit.point, out.normal);
    return true;
  }

  function raycast(origin, dir, maxDist, out) {
    return queryRaycast(walkData, origin, dir, maxDist, out);
  }

  function raycastSegment(p0, p1, out) {
    _segDir.subVectors(p1, p0);
    const len = _segDir.length();
    if (len < 0.0001) return false;
    _segDir.divideScalar(len);
    return queryRaycast(walkData, p0, _segDir, len, out);
  }

  function closestPoint(point, out, maxDist = 4.0) {
    const res = walkData.bvh.closestPointToPoint(point, _cpTarget, 0, maxDist);
    if (!res || res.faceIndex < 0) return false;
    out.point.copy(res.point);
    out.distance = res.distance;
    out.faceIndex = res.faceIndex;
    out.kind = walkData.kinds[res.faceIndex] ?? SURFACE_KINDS.LOG;
    out.kindName = SURFACE_KIND_NAMES[out.kind] || 'log';
    interpolateSmoothNormal(walkData, res.faceIndex, res.point, out.normal);
    return true;
  }

  function cameraRaycast(origin, dir, maxDist, out) {
    return queryRaycast(camData, origin, dir, maxDist, out);
  }

  function dispose() {
    walkData.geo.dispose();
    camData.geo.dispose();
  }

  return {
    raycast,
    raycastSegment,
    closestPoint,
    cameraRaycast,
    playableBounds,
    stats: {
      walkTriangles: walkCollector.kinds.length,
      cameraTriangles: camCollector.kinds.length
    },
    dispose
  };
}
