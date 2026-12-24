// The look: light in flat steps, pen hatching in the shade, and a shape signal in the picture's alpha that post.js turns into ink lines.
// Has to be imported before anything is drawn, because it edits the stock shader pieces.
import * as THREE from 'three';
const C = THREE.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) throw new Error('shader piece changed: ' + k); C[k] = C[k].replace(a, b); };
C.lights_physical_pars_fragment = `float toonRamp(float x){ return smoothstep(-.01, .07, x) * .46 + smoothstep(.30, .42, x) * .36 + .18 * max(x, 0.); }
` + C.lights_physical_pars_fragment;
{ const i = C.lights_physical_pars_fragment.indexOf('void RE_Direct_Physical'), a = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', s = C.lights_physical_pars_fragment, j = s.indexOf(a, i); if (i < 0 || j < 0) throw new Error('shader piece changed: direct light'); C.lights_physical_pars_fragment = s.slice(0, j) + 'float dotNL = toonRamp( dot( geometryNormal, directLight.direction ) );' + s.slice(j + a.length); }
// a bright rim from the sky on people and guns
C.lights_fragment_end += `
#ifdef RIM
{ vec3 rl = irradiance;
#ifdef USE_ENVMAP
rl += getIBLIrradiance(normal);
#endif
float rk = smoothstep(.60, .74, 1. - saturate(dot(normal, geometryViewDir))) * smoothstep(-.35, .5, normal.y); reflectedLight.indirectDiffuse += rl * .3183 * rk * RIM * (material.diffuseColor * 1.1 + .06); }
#endif
reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.55)) * smoothstep(.02, .10, max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.b));`;
/** goes at the end of a surface shader: hatching where the light does not reach */
export const HATCH = `{ float dl = dot(reflectedLight.directDiffuse, vec3(1.)) / (dot(diffuseColor.rgb, vec3(1.)) + .02); float sh = 1. - smoothstep(.04, .5, dl); float hz = vViewPosition.z; float fd = sh * (1. - smoothstep(9., 24., hz)); if (fd > .01) { float q = (vWP.x + vWP.z) * .62 + vWP.y * .9, w = q * 13. + sin(vWP.x * 3.1 + vWP.y * 2.3) * .5 + sin(vWP.z * 4.3) * .4; float pw = fwidth(w); float ln = smoothstep(.70, .70 + pw * 1.4 + .06, abs(fract(w) - .5) * 2.) * (1. - smoothstep(.35, .7, pw)); float br = sin(vWP.x * 5.3 + vWP.y * 1.7) + sin(vWP.z * 4.7 - vWP.y * 3.9) + sin((vWP.x - vWP.z) * 2.1); ln *= smoothstep(.2, .7, br); float k = 1. - ln * fd * .34; reflectedLight.indirectDiffuse *= k; reflectedLight.directDiffuse *= k; } }`;
/** the shape signal: straight across any flat face, a jump at every edge. below .9 means no ink */
export const SHAPE = `
#ifndef NW
#define NW .30
#endif
#ifdef OPAQUE
{ float iz = max(vViewPosition.z, .8), fd = 1. - smoothstep(18., 190., iz) * .93; gl_FragColor.a = 1. + fd * (.6 + NW * dot(vWN, vec3(.37, .61, .93)) + 6. / iz); }
#endif`;
export const NOINK = 'gl_FragColor.a = -7.;';
