// Shared dimensions and coordinate helpers.
// Plan coordinates come from the as-built drawing (metres, x east, y plan-up). World: X = px - ox,
// Z = -(py - oy), Y up.
import * as THREE from 'three';
import W from '../data/wall.js';

// One wall for the whole page: 110 cm (site engineer; chosen by AITCO for every view, 23-12-2026). Courses, cap and
// block proportions follow the site photos, scaled to that height. The numbers live in tools/wall/build_wall.py.
export const COURSE = W.H;
export const COURSES = W.courses;
export const CAP = W.capH;
export const WALL_H = COURSE * COURSES + CAP;
export const WALL_T = 0.38;      // outer to inner wall line, measured in the drawing
export const GRAVEL = 0.70;      // site engineer: 70 cm gravel
export const SOIL_TOP = WALL_H - 0.015;     // 40 cm soil on the gravel, flush with the cap (photos)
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
