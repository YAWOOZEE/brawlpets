// Wing flap for an unrigged flying model (the Gremlin). Meshy couldn't rig it, so its wings are hinged in the vertex
// shader: everything far out to the side and above the claws rotates about a shoulder hinge on each side, blended in
// smoothly so nothing tears. Model space: Y up, face +Z, wings along X.
import * as THREE from 'three';

export const FLAP = {
  hinge: 0.42,    // hinge distance from the centre, as a share of the half wingspan
  blend: 0.2,     // how far past the hinge the bend fades in (smooth shoulder)
  lowY: -0.12,    // below this height share (-0.5 bottom .. 0.5 top) nothing moves: the claws hang still
  up: 0.95,       // wing angle at the top of the stroke (radians)
  down: -0.55,    // wing angle at the bottom of the stroke
  rate: 2.1,      // wingbeats per second at normal speed
  legTrail: 0.16, // claws hang back a little while flying forward (radians)
  legSwing: 0.2,  // how far each leg swings forward and back (radians)
  legSide: 0.08,  // small side-to-side drift
};

// Wing angle over one beat (0..1): a quick, strong downstroke (40% of the beat) and a slower recovery upstroke.
export function wingAngle(beat) {
  const p = beat - Math.floor(beat);
  const k = p < 0.4 ? 0.5 + 0.5 * Math.cos(Math.PI * p / 0.4) : 0.5 - 0.5 * Math.cos(Math.PI * (p - 0.4) / 0.6);
  return FLAP.down + (FLAP.up - FLAP.down) * k;
}

// Body motion that goes with the wings: lifts on the downstroke, sinks a little on the upstroke.
export function bodyLift(beat) { return -Math.cos(2 * Math.PI * (beat - 0.2)) * 0.5; }

// Adds the hinge to a (cloned) material. uAngle is a { value } updated each frame with wingAngle(); uBeat is a
// { value } with the running beat count (drives the dangling legs).
export function flapMaterial(mat, geo, uAngle, uBeat) {
  geo.computeBoundingBox();
  const b = geo.boundingBox, c = b.getCenter(new THREE.Vector3()), hs = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uAngle, uBeat, uC: { value: c }, uH: { value: hs },
      uF: { value: new THREE.Vector3(FLAP.hinge, FLAP.blend, FLAP.lowY) },
      uL: { value: new THREE.Vector3(FLAP.legTrail, FLAP.legSwing, FLAP.legSide) } });
    sh.vertexShader = 'uniform float uAngle, uBeat; uniform vec3 uC, uH, uF, uL;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float fw_s, fw_a; vec3 fw_p = position - uC;
        {
          float ax = abs(fw_p.x) / uH.x, hy = fw_p.y / (2.0 * uH.y);
          fw_s = sign(fw_p.x);
          float w = smoothstep(uF.x, uF.x + uF.y, ax) * smoothstep(uF.z, uF.z + 0.18, hy);
          fw_a = uAngle * w;
          float cn = cos(fw_a), sn = sin(fw_a);
          objectNormal = vec3(objectNormal.x * cn - fw_s * objectNormal.y * sn, fw_s * objectNormal.x * sn + objectNormal.y * cn, objectNormal.z);
        }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          // Rotate about the shoulder hinge (x = ±hinge, y = wing root height), up = positive angle on both sides.
          vec2 piv = vec2(fw_s * uF.x * uH.x, 0.12 * uH.y);
          vec2 d = fw_p.xy - piv;
          float cn = cos(fw_a), sn = sin(fw_a);
          vec2 r = vec2(d.x * cn - fw_s * d.y * sn, fw_s * d.x * sn + d.y * cn);
          transformed.xy = piv + r + uC.xy;
        }
        {
          // Dangling claws: everything below the wings swings like a pendulum from the hips. The lower a point, the
          // further it moves, so the legs stay attached. Sides and front/back legs are out of step.
          float hy = fw_p.y / (2.0 * uH.y), hipY = uF.z * 2.0 * uH.y;
          float lw = smoothstep(uF.z + 0.04, uF.z - 0.22, hy);
          float depth = max(0.0, hipY - fw_p.y);
          float ph = 6.2832 * uBeat * 0.5 + fw_s * 1.7 + fw_p.z / uH.z * 2.2;
          float a = lw * (-uL.x + uL.y * sin(ph));
          transformed.z += depth * sin(a);
          transformed.y += depth * (1.0 - cos(a));
          transformed.x += depth * uL.z * lw * sin(ph * 0.5 + 1.3);
        }`);
  };
  mat.customProgramCacheKey = () => 'flap2';
}
