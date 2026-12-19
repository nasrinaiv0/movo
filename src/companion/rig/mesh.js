import {
  Bone, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Euler, Matrix4,
  MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, SphereGeometry,
  TubeGeometry, Vector3,
} from 'three';
import { pattern } from './pattern.js';

const roughness = { glass: .13, shine: .18, satin: .33, horn: .56, suede: .76, knit: .88, wool: .97 };
const inv = new Matrix4();
const point = new Vector3();
const normal = new Vector3();

function strand(shape, low) {
  const path = new CatmullRomCurve3(shape.points.map(([x, y, z]) => new Vector3(x, y, z)));
  const rows = shape.points.length;
  const sides = shape.surface === 'horn' ? (low ? 9 : 16) : low ? 6 : 10;
  const n = rows > 30 ? (rows - 1) * (low ? 1 : 2) : (rows - 1) * (low ? 2 : 4);
  const geom = new TubeGeometry(path, n, 1, sides, false);
  const vertex = geom.attributes.position;
  for (let i = 0; i <= n; i++) {
    const f = path.getUtoTmapping(i / n) * (rows - 1);
    const k = Math.min(rows - 2, Math.floor(f));
    const radius = shape.points[k][3] * (k + 1 - f) + shape.points[k + 1][3] * (f - k);
    const center = path.getPointAt(i / n);
    for (let j = 0; j <= sides; j++) {
      const ix = i * (sides + 1) + j;
      point.fromBufferAttribute(geom.attributes.normal, ix).multiplyScalar(radius).add(center);
      vertex.setXYZ(ix, point.x, point.y, point.z);
    }
  }
  // Rounded tips without open ends at a grazing camera angle.
  const indices = Array.from(geom.index.array);
  for (let i = 1; i < sides - 1; i++) {
    const last = n * (sides + 1);
    indices.push(0, i + 1, i, last, last + i, last + i + 1);
  }
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function fabric() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .84, metalness: 0 });
  // Object-space fibre grain stays attached to the rest skin. No large normal
  // maps, texture fetches, real-time shadow maps or post-processing passes.
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float finish; varying float vFinish; varying vec3 restP;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish=finish;restP=position;');
    shader.fragmentShader = 'varying float vFinish; varying vec3 restP;\n' +
      shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=vFinish;')
        .replace('#include <opaque_fragment>', `
          if(vFinish > .70){
            float rim = 1.0-max(0.,dot(normal,normalize(vViewPosition)));
            vec3 grain = fract(floor(restP*1.65)*vec3(.1031,.1030,.0973));
            grain += dot(grain,grain.yzx+33.33);
            float fuzz = fract((grain.x+grain.y)*grain.z);
            float weave = .5+.5*sin(restP.y*3.9+sin(restP.x*2.4));
            outgoingLight *= .964+.074*((vFinish>.86 && vFinish<.94) ? weave : fuzz);
            outgoingLight += (diffuseColor.rgb+.07)*(.15*rim*rim);
          } else if(vFinish < .2) {
            outgoingLight += diffuseColor.rgb*.16;
          }
          #include <opaque_fragment>
        `);
  };
  return material;
}

// Combine rigid skin weights and baked proximity occlusion into a single draw.
// Shape-level culling keeps the one-time ambient calculation bounded on phones.
export function makeSkin(sign, { low = false, accent, costume } = {}) {
  const { joints, shapes, actors } = pattern(sign, accent, costume);
  const byName = new Map(joints.map((j, i) => [j.id, i]));
  const bones = joints.map(j => {
    const bone = new Bone();
    bone.name = j.id;
    bone.position.fromArray(j.at);
    if (j.parent) bone.position.sub(point.fromArray(joints[byName.get(j.parent)].at));
    return bone;
  });
  joints.forEach((j, i) => { if (j.parent) bones[byName.get(j.parent)].add(bones[i]); });
  const vertices = [], normals = [], colors = [], finishes = [], indices = [], skin = [], weights = [];
  const spheres = new Map();
  const occluders = shapes.filter(s => s.radii && Math.min(...s.radii) >= 6).map(s => ({
    shape: s, r: Math.min(...s.radii) * .93, at: s.at,
  }));
  for (const s of shapes) {
    const start = vertices.length / 3;
    const tint = new Color('#' + s.color);
    const round = !!s.radii;
    let geo;
    if (round) {
      const r = Math.max(...s.radii);
      const width = r > 32 ? 34 : r > 14 ? 20 : r > 5 ? 14 : 10;
      const seg = low ? Math.max(6, Math.ceil(width * .62)) : width;
      if (!spheres.has(seg)) spheres.set(seg, new SphereGeometry(1, seg, Math.max(5, Math.round(seg * .67))));
      geo = spheres.get(seg);
      inv.compose(new Vector3(...s.at), new Quaternion().setFromEuler(new Euler(s.tilt, s.yaw, s.roll)), new Vector3(...s.radii));
    } else geo = strand(s, low);
    const neighbors = round && s.surface !== 'shine' ? occluders.filter(o => o.shape !== s &&
      (s.at[0]-o.at[0])**2 + (s.at[1]-o.at[1])**2 + (s.at[2]-o.at[2])**2 < (o.r + Math.max(...s.radii) + 13)**2) : [];
    const bone = byName.get(s.joint);
    for (let i = 0; i < geo.attributes.position.count; i++) {
      point.fromBufferAttribute(geo.attributes.position, i);
      normal.fromBufferAttribute(geo.attributes.normal, i);
      if (round) {
        point.applyMatrix4(inv);
        const { x, y, z } = normal;
        normal.set(x / s.radii[0] ** 2, y / s.radii[1] ** 2, z / s.radii[2] ** 2).transformDirection(inv);
      }
      let ao = 1;
      for (const o of neighbors) {
        const x = o.at[0] - point.x, y = o.at[1] - point.y, z = o.at[2] - point.z;
        const distance = Math.sqrt(x*x+y*y+z*z);
        const light = (x*normal.x+y*normal.y+z*normal.z+o.r) / (distance+o.r);
        if (light > 0 && distance < o.r + 12) ao *= 1 - .38 * light * Math.min(1, (o.r + 12 - distance) / 12);
      }
      ao = Math.max(.51, ao);
      vertices.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(tint.r * ao, tint.g * ao * ao ** .17, tint.b * ao * ao ** .29);
      finishes.push(roughness[s.surface] || .8);
      skin.push(bone, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
    for (let k = 0; k < geo.index.count; k++) indices.push(start + geo.index.getX(k));
    if (!round) geo.dispose();
  }
  spheres.forEach(s => s.dispose());
  const geometry = new BufferGeometry();
  const attr = (name, values, n, Type = Float32Array) => geometry.setAttribute(name, new BufferAttribute(new Type(values), n));
  attr('position', vertices, 3);
  attr('normal', normals, 3);
  attr('color', colors, 3);
  attr('finish', finishes, 1);
  attr('skinIndex', skin, 4, Uint16Array);
  attr('skinWeight', weights, 4);
  geometry.setIndex(indices);
  const mesh = new SkinnedMesh(geometry, fabric());
  mesh.name = 'MOVO_' + sign;
  mesh.add(bones[0]);
  mesh.frustumCulled = false;
  mesh.bind(new Skeleton(bones));
  return { mesh, actors, bones: Object.fromEntries(bones.map(b => [b.name, b])),
    dispose() { mesh.skeleton.dispose(); geometry.dispose(); mesh.material.dispose(); } };
}
