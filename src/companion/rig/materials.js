import {
  Data3DTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, MeshStandardMaterial, RepeatWrapping, RGFormat, UnsignedByteType,
} from 'three';
import { GRAIN, strands } from './surfaces.js';

function volume() {
  const texture = new Data3DTexture(strands(), GRAIN, GRAIN, GRAIN);
  texture.format = RGFormat;
  texture.type = UnsignedByteType;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

// Shared by the skin and its fur, so stitches line up through every layer.
const common = `
  uniform highp sampler3D grain;
  varying vec3 vFinish; varying vec3 vCloth; varying vec3 vRest;
  // Height of a stocking stitch: two leaning loops per column.
  float stitch(vec2 at, out float edge) {
    float x = fract(at.y) - .5, lean = abs(x);
    float y = fract(at.x - lean * 1.15) - .5;
    float loop = 1. - smoothstep(.10, .25, abs(lean - .25)) ;
    edge = loop * (1. - .75 * smoothstep(.22, .5, abs(y)));
    return edge;
  }
  // Hair lying along a lock: long streaks that wander a little.
  float tress() {
    float s = texture(grain, vec3(vCloth.x * .0042 + .3, vCloth.y * (.5 + .062 * vCloth.z) + .012 * sin(vCloth.x * .17), .21)).r;
    s = .74 + .40 * smoothstep(.12, .72, s);
    // Wool is soft and frizzy, so its streaks are faint.
    return vFinish.z > .5 ? mix(1., s, .38) : s;
  }
  vec2 weave() { return vec2(vCloth.x * .30, vCloth.y * floor(6.2832 * vCloth.z * .22 + .5)); }
`;
const varyings = 'attribute vec3 finish; attribute vec3 cloth; varying vec3 vFinish; varying vec3 vCloth; varying vec3 vRest;\n';
const pass = 'vFinish = finish; vCloth = cloth; vRest = position;\n';

export function skinMaterial(lids) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const grain = volume();
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain };
    shader.uniforms.lids = { value: lids };
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + pass);
    shader.fragmentShader = common + `
      uniform vec2 lids[4];
      float lidded = 0.;
    ` + shader.fragmentShader
      .replace('void main() {', `vec3 bump(vec3 n, float height) {
        vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
        float hx = dFdx(height), hy = dFdy(height);
        vec3 a = cross(py, n), b = cross(n, px);
        float det = dot(px, a);
        return normalize(abs(det) * n + sign(det) * (hx * a + hy * b));
      }
      void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int kind = int(vFinish.y + .5);
        float rough = vFinish.x, height = 0.;
        vec2 fine = texture(grain, vRest * .09).rg, coarse = texture(grain, vRest * .021).rg;
        if (kind == 1) {
          // Horn: soft growth lines, a little darker in the grooves.
          float fibre = texture(grain, vec3(vCloth.x * .010, vCloth.y * 1.4, .37)).r;
          height = fibre * .10;
          diffuseColor.rgb *= .92 + .12 * fibre + .06 * (coarse.g - .5);
        } else if (kind == 2) {
          float pore = texture(grain, vRest * .17).r;
          height = pore * .07;
          diffuseColor.rgb *= .95 + .07 * pore + .08 * (coarse.r - .4);
        } else if (kind == 3) {
          float edge; float loop = stitch(weave(), edge);
          height = loop * 1.;
          diffuseColor.rgb *= .62 + .45 * loop;
        } else if (kind == 5 || kind == 8) {
          // Overlapping fish scales, laid around a rounded shape or in rows along a tail.
          vec2 at = kind == 8 ? vec2(vCloth.y * floor(.86 * vCloth.z + .5), vCloth.x * .155)
            : vec2(atan(vCloth.x, vCloth.z) * 5.2, asin(clamp(vCloth.y, -1., 1.)) * 7.6);
          float line = floor(at.y); at.x += .5 * mod(line, 2.);
          vec2 f = fract(at) - vec2(.5, 0.);
          float rise = f.y - (.5 - sqrt(max(0., .25 - f.x * f.x)));
          float tile = rise < 0. ? 1. : smoothstep(-.05, .42, rise);
          height = tile * (kind == 8 ? .5 : .16);
          diffuseColor.rgb *= kind == 8 ? .74 + .30 * tile : .92 + .11 * tile;
          if (kind == 8) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .70, .48), .34 * smoothstep(.80, .97, tile) * step(0., rise));
        } else if (kind == 7) {
          float hair = tress();
          height = hair * .5;
          diffuseColor.rgb *= hair;
        } else if (kind == 6) {
          // Woven cloth. A hemmed piece has running stitches along both edges.
          float thread = texture(grain, vRest * .24).r;
          height = thread * .10;
          diffuseColor.rgb *= .88 + .18 * thread;
          if (vFinish.z > .5) {
            float across = abs(cos(vCloth.y * 6.2832)), run = fract(vCloth.x * .21);
            float seam = (1. - smoothstep(.035, .06, abs(across - .82))) * smoothstep(.10, .18, run) * (1. - smoothstep(.70, .78, run));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .69, .47), seam);
          }
        } else if (kind == 4) {
          vec2 e = vCloth.xy; float r = length(e);
          vec2 lid = lids[clamp(int(vFinish.z + .5) - 1, 0, 3)];
          vec3 skin = diffuseColor.rgb;
          float soft = fwidth(e.y) + .012;
          // A dark bead with a thin warm rim, lit from below like polished wood.
          vec3 eye = mix(vec3(.016, .010, .009), vec3(.085, .036, .018), smoothstep(.5, .98, r) * smoothstep(.2, -.9, e.y));
          float cut = mix(1.06, -.62, lid.x) + lid.y * e.x + mix(-.30, .30, lid.x) * e.x * e.x;
          float lash = smoothstep(cut - .13 - soft, cut - .13 + soft, e.y);
          lidded = smoothstep(cut - soft, cut + soft, e.y);
          diffuseColor.rgb = mix(eye, vec3(.040, .020, .016), lash);
          diffuseColor.rgb = mix(diffuseColor.rgb, skin, lidded);
          rough = mix(rough, .85, max(lash, lidded));
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(rough, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vFinish.z > 8.5) metalnessFactor = 1.;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (kind > 0 && kind != 4) normal = bump(normal, height);')
      .replace('#include <opaque_fragment>', `
        if (kind == 4) {
          // One small round highlight and a faint bounce, the same in both eyes.
          float shine = 1. - smoothstep(.17, .23, length(vCloth.xy - vec2(-.30, .38)));
          shine += .22 * (1. - smoothstep(.06, .15, length(vCloth.xy - vec2(.30, -.36))));
          outgoingLight = mix(outgoingLight, vec3(1., .985, .96), clamp(shine, 0., 1.) * (1. - lidded));
        }
        #include <opaque_fragment>`);
  };
  material.addEventListener('dispose', () => grain.dispose());
  return material;
}

/*
 * One layer of hair. A strand is a cone in the strand volume: higher layers keep only its core, so the layers together
 * read as separate tapering hairs. Roots are shaded, tips catch the light behind them.
 */
export function furMaterial() {
  const layers = { value: 20 };
  const material = new MeshLambertMaterial({ vertexColors: true, transparent: true });
  const grain = volume();
  material.userData.layers = layers;
  material.onBeforeCompile = shader => {
    shader.uniforms.grain = { value: grain };
    shader.uniforms.layers = layers;
    shader.vertexShader = varyings + `
      attribute vec4 fur; attribute float comb; attribute float layer; uniform float layers;
      varying vec4 vFur; varying float vHeight;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${pass}
      vFur = fur; vHeight = layer / layers;
      vec3 fall = vec3(0., -1., 0.) - normal * dot(normal, vec3(0., -1., 0.));
      transformed += normalize(normal + fall * comb * vHeight) * fur.x * vHeight;`);
    shader.fragmentShader = 'varying vec4 vFur; varying float vHeight; float hairShade = 1.;\n' + common + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float tuft = texture(grain, vRest * (.0135 + .010 * vFur.z)).r;
        vec2 lean = texture(grain, vRest * .031 + .37).rg;
        float turn = lean.g * 6.2832 + vHeight * (3.5 + 3. * lean.r);
        vec3 at = vRest * vFur.z / 16. * 2.35 + vFur.y * vHeight * .050 * vec3(sin(turn), cos(turn), sin(turn * .8 + 1.7));
        vec2 hair = texture(grain, at).rg;
        float reach = mix(1., .38 + .92 * smoothstep(.18, .72, tuft), vFur.w) * (.72 + .28 * hair.g);
        float h = vHeight / max(.05, reach);
        float body = hair.r - h * .62;
        float blur = fwidth(hair.r) * .7 + .035;
        float cover = smoothstep(-blur, blur, body) * smoothstep(1.06, .92, h);
        if (cover < .06) discard;
        diffuseColor.a *= cover;
        // Long hair is dark at the root. Short fuzz shades itself less, so faces stay soft.
        float deep = smoothstep(.5, 3.6, vFur.x);
        hairShade = mix(mix(.93, .52, deep), mix(1.01, 1.05, deep), smoothstep(0., .95, h)) * mix(1., .70 + .38 * smoothstep(.15, .7, tuft), vFur.w);
        diffuseColor.rgb *= mix(mix(vec3(1.), diffuseColor.rgb * .75 + .25, deep), vec3(1.), smoothstep(.0, .8, h)) * hairShade * mix(1., .80 + .40 * hair.g, .35 + .5 * deep);
        if (vFinish.y > 6.5) diffuseColor.rgb *= tress();
        if (vFinish.y > 2.5 && vFinish.y < 3.5) { float edge; diffuseColor.rgb *= .5 + .62 * stitch(weave(), edge); }`)
      .replace('#include <opaque_fragment>', `
        float back = 1. - max(0., dot(normal, normalize(vViewPosition)));
        outgoingLight += (diffuseColor.rgb * .7 + .02) * vec3(1., .95, .88) * (.26 * back * back * back) * vHeight;
        #include <opaque_fragment>`);
  };
  material.addEventListener('dispose', () => grain.dispose());
  return material;
}
