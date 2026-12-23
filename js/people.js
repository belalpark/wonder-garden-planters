// The visitors of life.js as drawn: eight invented people modelled in Blender (tools/people), their clothes
// simulated there while they stand, walk and sit. data/people.js holds, per person, three versions (near with a
// texture, middle and far with colours at the points) and where every point is in 15 pictures of the body: 12 of
// one stride, standing, standing with a hand raised, sitting. They go into one texture on the graphics card; the
// vertex shader looks the two nearest pictures up and mixes them, so a crowd costs a few draw calls.
import * as THREE from 'three';
import { SUN } from './const.js?v=560248f2fa';

const WIDTH = 2048;
export const STAND = 12, TALK = 13, SIT = 14;
const LEVELS = 3;

function bytes(b64) {
  const s = atob(b64), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a.buffer;
}

// where the points are in every picture (page axes, metres) and the normals of the surface there
function unpack(buf, e, frames) {
  const n = e.n, mid = new Uint16Array(buf, e.mid, n * 3), amp = new Uint16Array(buf, e.amp, n * 3), d = new Int8Array(buf, e.d, frames * n * 3);
  let idx = new Uint16Array(buf, e.idx, e.t * 3);
  if (e.of != null) { const of = new Uint16Array(buf, e.of, e.m); idx = idx.map((i) => of[i]); }   // near version: the point behind each textured point
  const P = new Float32Array(frames * n * 3), N = new Float32Array(frames * n * 3);
  for (let f = 0; f < frames; f++) {
    const o = f * n * 3;
    for (let i = 0; i < n * 3; i++) { const c = i % 3; P[o + i] = e.lo[c] + mid[i] / 65535 * (e.hi[c] - e.lo[c]) + amp[i] / 65535 * e.am * d[o + i] / 127; }
    for (let t = 0; t < idx.length; t += 3) {
      const a = o + idx[t] * 3, b = o + idx[t + 1] * 3, c = o + idx[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; }
    }
    for (let i = o; i < o + n * 3; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  }
  return { P, N, idx };
}

function geometry(buf, e, base, U) {
  const g = new THREE.BufferGeometry(), part = new Uint8Array(buf, e.part, e.n), o = STAND * e.n * 3;
  let from, index;
  if (e.uv != null) {
    from = Array.from(new Uint16Array(buf, e.of, e.m)); index = Array.from(new Uint16Array(buf, e.idx, e.t * 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf.slice(e.uv, e.uv + e.m * 4)), 2, true));
  } else {
    from = Array.from({ length: e.n }, (_, i) => i); index = Array.from(U.idx);
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(buf.slice(e.col, e.col + e.n * 3)), 3, true));
  }
  const take = (a) => { const r = new Float32Array(from.length * 3); from.forEach((v, i) => { for (let c = 0; c < 3; c++) r[i * 3 + c] = a[o + v * 3 + c]; }); return new THREE.BufferAttribute(r, 3); };
  g.setAttribute('position', take(U.P)); g.setAttribute('normal', take(U.N));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(from.map((v) => base + v), 1));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(from.map((v) => part[v]), 1));
  g.setIndex(index);
  return g;
}

// The body's point and normal for this vertex, from the texture: iWalk is the phase of the stride, how much of the
// walk shows (0 standing still), and the picture to rest in.
const pars = (total) => `
  uniform highp sampler2D uBody; attribute float aAt; attribute vec3 iWalk;
  vec3 bodyAt( float f, int k ) { int i = ( int( aAt + 0.5 ) + int( f + 0.5 ) * ${total} ) * 2 + k; return texelFetch( uBody, ivec2( i % ${WIDTH}, i / ${WIDTH} ), 0 ).xyz; }
  vec3 body( int what ) {
    vec3 p = bodyAt( iWalk.z, what );
    if ( iWalk.y < 0.001 ) return p;
    float ft = fract( iWalk.x / 6.2831853 ) * 12.0, fa = mod( floor( ft ), 12.0 ), fb = mod( fa + 1.0, 12.0 );
    return mix( p, mix( bodyAt( fa, what ), bodyAt( fb, what ), fract( ft ) ), iWalk.y );
  }`;

// iC1 clothes, iC2 trousers, iC3 head cover or hair, iSkin: they tint the parts, which are painted near white.
function material(tex, total, map) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, map });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBody = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>${pars(total)}
        varying float vSkin;
        attribute float aPart; attribute vec3 iC1; attribute vec3 iC2; attribute vec3 iC3; attribute vec3 iSkin; ${map ? '' : 'attribute vec3 aCol;'}`)
      .replace('#include <color_vertex>', `vColor = aPart < 0.5 ? iC1 : aPart < 1.5 ? iC2 : aPart < 2.5 ? iSkin : aPart < 3.5 ? iC3 : vec3( 1.0 );
        ${map ? '' : 'vColor *= pow( aCol, vec3( 2.2 ) );'}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( body( 1 ) + vec3( 0.0, 1e-5, 0.0 ) );')
      .replace('#include <begin_vertex>', 'vec3 transformed = body( 0 ); vSkin = aPart > 1.5 && aPart < 2.5 ? 1.0 : 0.0;');
    // light that enters skin and comes out beside the lit spot: a warm fill, so no face has a black side
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSkin;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.30, 0.24, 0.21 ) * vSkin;');
  };
  mat.customProgramCacheKey = () => 'people' + (map ? 'near' : 'far');
  return mat;
}

// The shadow a person throws: the far version flattened onto the ground along the sun's rays. The scene's shadow
// map is drawn only when something large moves, so it cannot carry walking people. Darkens only ground the sun
// reaches. uPlane is the ground's own depth at each pixel: every layer of the flat body lands on exactly the same
// depth and only the first is drawn, so the shadow is even.
const LIFT = 0.012;
function shadowMaterial(tex, total) {
  const mat = new THREE.ShadowMaterial({ color: 0x05070c, opacity: 0.6, depthWrite: true, depthFunc: THREE.LessDepth, side: THREE.DoubleSide });
  mat.userData.plane = { value: new THREE.Vector3() };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBody = { value: tex }; sh.uniforms.uPlane = mat.userData.plane;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + pars(total))
      .replace('#include <begin_vertex>', 'vec3 transformed = body( 0 );')
      .replace('#include <project_vertex>', `vec4 flatP = modelMatrix * instanceMatrix * vec4( transformed, 1.0 );
        flatP.xz -= vec2( ${(SUN.x / SUN.y).toFixed(5)}, ${(SUN.z / SUN.y).toFixed(5)} ) * flatP.y; flatP.y = ${LIFT};
        vec4 mvPosition = viewMatrix * flatP; gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = flatP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPlane;')
      .replace('( 1.0 - getShadowMask() )', 'getShadowMask()')
      .replace('void main() {', 'void main() {\n  gl_FragDepth = dot( vec3( gl_FragCoord.xy, 1.0 ), uPlane );');
  };
  mat.customProgramCacheKey = () => 'peopleshadow';
  return mat;
}
// depth of the plane y = LIFT as a x + b y + c over the picture's pixels
const m3 = new THREE.Matrix3(), rhs = new THREE.Vector3(), pv = new THREE.Matrix4();
export function groundDepth(cam, w, h, out) {
  const e = pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, at = (r, c) => (c === 1 ? e[4 + r] * LIFT + e[12 + r] : e[c * 4 + r]);
  m3.set(at(0, 0), at(1, 0), at(3, 0), at(0, 1), at(1, 1), at(3, 1), at(0, 2), at(1, 2), at(3, 2));
  rhs.set(at(2, 0), at(2, 1), at(2, 2)).applyMatrix3(m3.invert());
  out.set(rhs.x / w, rhs.y / h, (rhs.z - rhs.x - rhs.y) / 2 + 0.5 - 1e-6);
}

// → { who: [{ name, h, step, seat, geos: [near, middle, far], tris }], mats: [near, other], shade }
export async function loadPeople() {
  const { PEOPLE, DATA } = await import('../data/people.js?v=560248f2fa');
  const buf = bytes(DATA), F = PEOPLE.frames, all = [];
  let total = 0;
  for (const w of PEOPLE.who) for (const e of w.lod) { all.push({ e, base: total }); total += e.n; }
  const rows = Math.ceil(total * F * 2 / WIDTH), T = new Uint16Array(WIDTH * rows * 4), half = THREE.DataUtils.toHalfFloat;
  for (const it of all) {
    const U = unpack(buf, it.e, F), n = it.e.n;
    for (let f = 0; f < F; f++) for (let i = 0; i < n; i++) {
      const s = (f * n + i) * 3, o = (it.base + i + f * total) * 8;
      for (let c = 0; c < 3; c++) { T[o + c] = half(U.P[s + c]); T[o + 4 + c] = half(U.N[s + c]); }
    }
    it.geo = geometry(buf, it.e, it.base, U);
    await new Promise((r) => setTimeout(r, 0));   // a breath between people: the page stays responsive
  }
  const tex = new THREE.DataTexture(T, WIDTH, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const map = new THREE.TextureLoader().load('img/people.webp?v=560248f2fa');
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mats = [material(tex, total, map), material(tex, total, null)], shade = shadowMaterial(tex, total);
  const who = PEOPLE.who.map((w, i) => ({ name: w.name, h: w.h, step: w.step, seat: w.seat, geos: [0, 1, 2].map((l) => all[i * LEVELS + l].geo), tris: w.lod.map((e) => e.t) }));
  return { who, mats, shade, map, tex };
}
