// Shared dimensions and coordinate helpers.
// Plan coordinates come from the as-built drawing (metres, x east, y plan-up). World: X = px - ox,
// Z = -(py - oy), Y up.
import * as THREE from 'three';

export const COURSE = 0.20;      // block course height (photos: 40 x 20 cm faces)
export const COURSES = 5;        // 5 courses + cap = 110 cm (site engineer: wall height 110 cm)
export const CAP = 0.10;
export const WALL_H = COURSE * COURSES + CAP;
export const WALL_T = 0.38;      // outer to inner wall line, measured in the drawing
export const BLOCK_L = 0.40;
export const GRAVEL = 0.70;      // site engineer: 70 cm gravel
export const SOIL_TOP = 1.085;   // 40 cm soil on the gravel, flush with the cap (photos)
// Trial (belal, 23-12-2026): planters whose wall is the one modelled in Blender from the site photos (wallmodel.js)
export const WALL_MODEL = ['P04'];
export const ORIGIN = [-102.5, -82];

export const wx = (px) => px - ORIGIN[0];
export const wz = (py) => -(py - ORIGIN[1]);
export const toW = (p, y = 0) => new THREE.Vector3(p[0] - ORIGIN[0], y, -(p[1] - ORIGIN[1]));
export const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const mixc = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// Offset a closed CCW ring by d metres (d > 0 outward), mitred and clamped at sharp corners.
export function offsetRing(ring, d) {
  const n = ring.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = ring[(i - 1 + n) % n], b = ring[i], c = ring[(i + 1) % n];
    let ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    const lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1;
    ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    let nx = uy + vy, ny = -(ux + vx);
    const l = Math.hypot(nx, ny);
    if (l < 1e-6) { nx = uy; ny = -ux; } else { nx /= l; ny /= l; }
    const cos = Math.max(0.35, nx * uy + ny * -ux);
    out.push([b[0] + nx * d / cos, b[1] + ny * d / cos]);
  }
  return out;
}

// Sun direction (unit vector from the scene towards the sun). Chosen for the picture, not surveyed.
export const SUN = new THREE.Vector3(-0.52, 0.66, 0.54).normalize();
