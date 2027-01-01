// The soft shine around lamps in the evening: one draw for all of them, added to the picture.
import * as THREE from 'three';

const VS = 'attribute vec3 aG, aK; varying vec2 vC; varying vec3 vK; void main(){ vK = aK; vec4 m = modelViewMatrix * vec4(position, 1.0); m.xyz += normalize(-m.xyz) * 0.15; m.xy += aG.xy * aG.z; vC = aG.xy; gl_Position = projectionMatrix * m; }';
const FS = 'uniform vec3 uC; uniform float uK; varying vec2 vC; varying vec3 vK; void main(){ float d = dot(vC, vC); gl_FragColor = vec4(uC * vK * max(0.0, exp(-d * 4.6) - 0.0101) * (1.0 + uK * exp(-d * 40.0)), 1.0); }';
/** list: [x, y, z, radius, its own tint as a list of three, if it has one]; core: how much brighter the middle is */
export function glows(scene, list, color = [0.34, 0.215, 0.1], core = 1.6) {
  if (!list.length) return; const p = [], g = [], t = [], ix = []; list.forEach(([x, y, z, r, c = [1, 1, 1]], i) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x, y, z); g.push(a, b, r); t.push(...c); } ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(g, 3)); geo.setAttribute('aK', new THREE.Float32BufferAttribute(t, 3)); geo.setIndex(ix); geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Vector3(...color) }, uK: { value: core } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.renderOrder = 6; m.userData.noAO = true; m.name = 'glow'; scene.add(m); return m;
}
