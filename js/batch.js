// Joins static meshes that share a look into one mesh: far fewer draw calls for the processor.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const sig = (m) => { // two materials with the same signature draw the same
  if (m.userData.sig) return m.userData.sig;
  if (m._obc || m.isShaderMaterial) return m.uuid;
  return [m.type, m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.clearcoat, m.clearcoatRoughness, m.side, m.envMapIntensity, m.vertexColors, m.flatShading, m.alphaTest, m.map?.uuid, m.normalMap?.uuid, m.roughnessMap?.uuid, m.metalnessMap?.uuid, m.emissiveMap?.uuid, m.alphaMap?.uuid, m.bumpMap?.uuid, m.aoMap?.uuid, m.lightMap?.uuid, m.polygonOffset, m.polygonOffsetFactor, m.toneMapped, m.fog, m.opacity].join('|');
};
/** cell: on big maps, meshes with many triangles are joined per square of that size, so that what lies behind the camera or outside the shadow map is not drawn */
export function batchStatic(scene, skip, cell = 0) {
  const by = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o === skip || !o.visible || Array.isArray(o.material) || o.material.transparent || o.material.isShaderMaterial || o.children.length || o.renderOrder || o.customDepthMaterial || o.userData.levels) return;
    const n = o.geometry.attributes.position.count; if (n > 60000 || o.geometry.morphAttributes.position || o.matrixWorld.determinant() < 0) return;
    const at = Object.keys(o.geometry.attributes).sort().map((k) => k + o.geometry.attributes[k].itemSize + o.geometry.attributes[k].array.constructor.name + o.geometry.attributes[k].normalized).join();
    const k = [sig(o.material), o.castShadow, o.receiveShadow, !!o.userData.noAO, at].join('#'); (by.get(k) || by.set(k, []).get(k)).push(o);
  });
  const lists = []; for (const l of by.values()) {
    if (!cell || l.reduce((a, m) => a + (m.geometry.index?.count ?? m.geometry.attributes.position.count), 0) < 36000) { lists.push(l); continue; }
    const q = new Map(); for (const m of l) { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); const c = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld), k = `${Math.floor(c.x / cell)}|${Math.floor(c.z / cell)}`; (q.get(k) || q.set(k, []).get(k)).push(m); } lists.push(...q.values());
  }
  let cut = 0;
  for (const list of lists) {
    if (list.length < 2) continue;
    const idx = list.every((m) => m.geometry.index), g = mergeGeometries(list.map((m) => (!idx && m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld)));
    if (!g) continue;
    const a = list[0], o = new THREE.Mesh(g, a.material); o.castShadow = a.castShadow; o.receiveShadow = a.receiveShadow; Object.assign(o.userData, a.userData); g.computeBoundingSphere();
    for (const m of list) m.parent.remove(m); scene.add(o); cut += list.length - 1;
  }
  return cut;
}
