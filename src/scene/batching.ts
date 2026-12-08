import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { logger } from '../utils/logger';

/** 将静态组内同材质、同阴影标记的网格按世界矩阵合批，显著降低 WebGL Draw Calls */
export function batchStaticMeshes(sourceRoot: THREE.Group, tag = 'Batcher'): THREE.Group {
  sourceRoot.updateMatrixWorld(true);
  const batchedRoot = new THREE.Group();
  batchedRoot.name = sourceRoot.name;

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    geometries: THREE.BufferGeometry[];
  }
  const buckets = new Map<string, Bucket>();
  const keepDirect: THREE.Object3D[] = [];

  sourceRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) {
      return;
    }
    const mat = obj.material;
    if (Array.isArray(mat) || mat.transparent) {
      const clone = new THREE.Mesh(obj.geometry, mat);
      obj.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
      clone.castShadow = obj.castShadow;
      clone.receiveShadow = obj.receiveShadow;
      clone.renderOrder = obj.renderOrder;
      clone.matrixAutoUpdate = false;
      clone.updateMatrix();
      keepDirect.push(clone);
      return;
    }

    const key = `${mat.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, geometries: [] };
      buckets.set(key, bucket);
    }

    const baked = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    baked.applyMatrix4(obj.matrixWorld);
    for (const attrName of Object.keys(baked.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        baked.deleteAttribute(attrName);
      }
    }
    if (!baked.attributes.normal) {
      baked.computeVertexNormals();
    }
    if (!baked.attributes.uv) {
      const count = baked.attributes.position.count;
      baked.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    bucket.geometries.push(baked);
  });

  for (const obj of keepDirect) {
    batchedRoot.add(obj);
  }

  let mergedCount = 0;
  for (const bucket of buckets.values()) {
    if (bucket.geometries.length === 1) {
      const singleMesh = new THREE.Mesh(bucket.geometries[0], bucket.material);
      singleMesh.castShadow = bucket.castShadow;
      singleMesh.receiveShadow = bucket.receiveShadow;
      singleMesh.matrixAutoUpdate = false;
      singleMesh.updateMatrix();
      batchedRoot.add(singleMesh);
      mergedCount += 1;
      continue;
    }
    const merged = mergeGeometries(bucket.geometries, false);
    for (const g of bucket.geometries) {
      g.dispose();
    }
    if (!merged) {
      logger.warn(tag, '部分静态几何体合批失败，已跳过该分组');
      continue;
    }
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    batchedRoot.add(mesh);
    mergedCount += 1;
  }

  logger.info(tag, `静态网格合批完成，输出 ${mergedCount + keepDirect.length} 个对象`);
  return batchedRoot;
}

/** 将局部对象（如可开合的柜门或抽屉）内的网格按局部坐标合批，同时保持其父级枢轴可动 */
export function batchLocalPivot(pivot: THREE.Group): void {
  pivot.updateMatrixWorld(true);
  const invPivot = pivot.matrixWorld.clone().invert();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    geometries: THREE.BufferGeometry[];
  }
  const buckets = new Map<string, Bucket>();
  const keepDirect: THREE.Object3D[] = [];
  const toRemove: THREE.Object3D[] = [];

  for (const child of [...pivot.children]) {
    toRemove.push(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        if (obj.parent && obj.parent !== pivot) {
          const lightLocalMat = new THREE.Matrix4().multiplyMatrices(invPivot, obj.matrixWorld);
          lightLocalMat.decompose(obj.position, obj.quaternion, obj.scale);
        }
        keepDirect.push(obj);
        return;
      }
      if (!(obj instanceof THREE.Mesh)) {
        return;
      }
      const mat = obj.material;
      const localMat = new THREE.Matrix4().multiplyMatrices(invPivot, obj.matrixWorld);
      if (Array.isArray(mat) || mat.transparent) {
        const cloneMesh = new THREE.Mesh(obj.geometry, mat);
        localMat.decompose(cloneMesh.position, cloneMesh.quaternion, cloneMesh.scale);
        cloneMesh.castShadow = obj.castShadow;
        cloneMesh.receiveShadow = obj.receiveShadow;
        cloneMesh.renderOrder = obj.renderOrder;
        cloneMesh.matrixAutoUpdate = false;
        cloneMesh.updateMatrix();
        keepDirect.push(cloneMesh);
        return;
      }

      const key = `${mat.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material: mat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, geometries: [] };
        buckets.set(key, bucket);
      }
      const baked = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      baked.applyMatrix4(localMat);
      for (const attrName of Object.keys(baked.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          baked.deleteAttribute(attrName);
        }
      }
      if (!baked.attributes.normal) {
        baked.computeVertexNormals();
      }
      if (!baked.attributes.uv) {
        const count = baked.attributes.position.count;
        baked.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      bucket.geometries.push(baked);
    });
  }

  for (const child of toRemove) {
    pivot.remove(child);
  }
  for (const obj of keepDirect) {
    pivot.add(obj);
  }
  for (const bucket of buckets.values()) {
    const geom = bucket.geometries.length === 1 ? bucket.geometries[0] : mergeGeometries(bucket.geometries, false);
    if (bucket.geometries.length > 1) {
      for (const g of bucket.geometries) g.dispose();
    }
    if (!geom) continue;
    const mesh = new THREE.Mesh(geom, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    pivot.add(mesh);
  }
}
