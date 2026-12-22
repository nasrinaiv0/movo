import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, OctahedronGeometry,
  SphereGeometry, TorusGeometry,
} from 'three';

// Small stage pieces exist only during the corresponding gesture. No purchase
// or save can be inferred from an action string: these are presentation only.
// A box with soft corners: every vertex moves to its nearest corner, then out by the radius.
export function pillow(w, h, d) {
  const geometry = new BoxGeometry(1, 1, 1, 5, 5, 5);
  const { position, normal } = geometry.attributes;
  const radius = Math.min(4, Math.min(w, h, d) * .42);
  for (let i = 0; i < position.count; i++) {
    const p = [position.getX(i), position.getY(i), position.getZ(i)];
    const length = Math.hypot(...p);
    const out = p.map(n => n / length);
    position.setXYZ(i, ...[w, h, d].map((size, k) => Math.sign(p[k]) * (size / 2 - radius) + out[k] * radius));
    normal.setXYZ(i, ...out);
  }
  return geometry;
}

const gold = 0xffbc3b, leaf = 0x287656, paper = 0xfff2d6, plum = 0x53365f, teal = 0x0f8796;
export function accessories(scene, sign, rig) {
  const mounts=[];
  const pair=sign==='gemini'||sign==='pisces';
  let previous, group, coin, pieces = [], update;
  const clear = () => {
    if (!group) return;
    for (const node of mounts.splice(0)) {
      node.removeFromParent();
      node.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    }
    scene.remove(group);
    group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    group = null;
    update = null;
    coin = null;
    pieces = [];
  };
  const put = (geometry, color, x, y, z, parent = group) => {
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: .82 }));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const orb = (tint, x, y, z, w, h, d, parent = group) => {
    const o = put(new SphereGeometry(1, 14, 10), tint, x, y, z, parent);
    o.scale.set(w, h, d);
    return o;
  };
  const box = (color, x, y, z, w, h, d) => put(pillow(w, h, d), color, x, y, z);
  // Express all dimensions in one actor's coordinates. Each twin owns its
  // own attachment and each prop follows skinning through the actual joint.
  const wear = (part,draw) => {
    for (const {prefix,size} of rig?.actors || [{prefix:'', size:1}]) {
      const parent=rig?.bones?.[prefix+part];
      const node=new Group();
      node.name='wear-'+part;
      if (parent) {
        node.scale.setScalar(size);
        parent.add(node);
        mounts.push(node);
      } else {
        node.position.y=part==='Head'?86:23;
        group.add(node);
      }
      draw(node);
    }
  };
  const wallet = (x, color) => {
    box(color, x, 38, 53, 46, 33, 13).rotation.z = -.04;
    box(paper, x, 54, 53, 35, 6, 5);
    box(gold, x + 12, 39, 61, 16, 9, 3);
    orb(color, x + 8, 39, 63, 2, 2, 1);
  };
  const token = () => {
    coin = new Group();
    group.add(coin);
    put(new CylinderGeometry(13, 13, 4.5, 32), gold, 0, 0, 0, coin).rotation.x = Math.PI/2;
    put(new TorusGeometry(10, 1, 6, 24), paper, 0, 0, 2.3, coin);
    put(new OctahedronGeometry(6), paper, 0, 0, 2.8, coin);
  };
  const build = action => {
    clear();
    group = new Group();
    scene.add(group);
    if (['income', 'expense', 'saving', 'transfer'].includes(action)) {
      if (action === 'transfer') { wallet(-51, leaf); wallet(51, plum); }
      if (action === 'saving') {
        orb(0xff928a, 0, 37, 56, 33, 21, 16);
        for (const side of [-1,1]) {
          orb(0xf2677a, side * 17, 52, 59, 6, 9, 4).rotation.z = side * -.4;
          orb(0x552437, side * 13, 39, 71, 2, 2.2, 2);
          orb(0xf2677a, side * 14, 18, 59, 6, 6, 5);
        }
        orb(0xffc1b7, 0, 33, 73, 11, 7, 3);
        for (const side of [-1,1]) orb(0x932f46, side * 4, 33, 76, 1.7, 2.4, 1);
        box(plum, 0, 58, 56, 15, 2, 4);
      }
      token();
      update = t => {
        const u = Math.min(1,t / .82);
        if (action === 'transfer') coin.position.set(-51 + 102*u, 61 + Math.sin(u * Math.PI)*33, 70);
        else if (action === 'saving') coin.position.set(-34 * (1-u), 90 - 36*u*u, 63);
        else coin.position.set((action === 'income' ? -1 : 1) * (79-37*u), 156 - 112*u*u, 63);
        coin.rotation.y = Math.PI * 2 * u;
        coin.scale.setScalar(action === 'saving' || action === 'transfer' ? Math.max(0,Math.min(1, 1 - (u-.8)*5)) : 1);
      };
    } else if (['celebrate','challenge','upgrade'].includes(action)) {
      const tint = action === 'upgrade' ? 0xccebf1 : gold;
      put(new CylinderGeometry(12, 16, 7, 18), plum, 0, 23, 64);
      put(new CylinderGeometry(5, 9, 15, 18), tint, 0, 33, 64);
      put(new CylinderGeometry(19, 9, 24, 22), tint, 0, 50, 64);
      for (const s of [-1, 1]) put(new TorusGeometry(8, 2.5, 6, 16), tint, 17*s, 52, 64);
      put(new OctahedronGeometry(8), paper, 0, 52, 80);
      for (let i=0; i<14; i++) {
        const piece=box([gold,teal,0xff7b80,paper][i%4],0,0,0,4,8,2);
        // A falling scrap would drag a dark speck across the face.
        piece.castShadow=false;
        pieces.push(piece);
      }
      update = t => {
        group.position.y = 12 * Math.sin(Math.min(Math.PI, t*2.05));
        pieces.forEach((piece,i) => {
          const p = Math.min(1,t/(1.25+i*.05));
          piece.position.set((i%2 ? -1 : 1) * (29+Math.sin(p*2)* (45+i%4*10)), 65 + Math.sin(p*Math.PI)*(99+i%5*9)-p*53, 28+i*3);
          piece.rotation.set(i+p*8,i+p*4,i-p*7);
          piece.scale.setScalar(Math.min(1,5*(1-p)));
        });
      };
    } else if (action === 'umbrella') {
      put(new CylinderGeometry(2, 2, 136, 9), plum, -57, 111, -52);
      // Keep the shaft behind every face, including the lower twin.
      put(new TorusGeometry(7,2,7,18,Math.PI), plum, -50, 43, 38).rotation.z=Math.PI;
      const canopy = put(new SphereGeometry(92, 40, 16, 0, Math.PI*2, 0, Math.PI/2), teal,-8,166,-60);
      canopy.scale.set(1,.48,.5);
      for(let i=0;i<6;i++) pieces.push(orb(0x77c8ee,0,0,0,2.5,5,2.5));
      update = t => pieces.forEach((piece,i) => piece.position.set((i%2 ? 1:-1)*(78+i*4),181-160*((i/6+t*1.3)%1),54));
    } else if (action === 'sunny') {
      wear('Head',node=>{
        for (const s of [-1,1]) {
          orb(0xb67632,21*s,37,68.5,19,15.5,5.1,node);
          orb(0x203447,21*s,37,70,17.7,14,5,node);
          orb(0x8bcdd1,21*s-5,42,74.6,6,2,1,node).rotation.z = .37;
          put(new BoxGeometry(3,3,29),gold,s*39,40,54,node).rotation.y=-s*.21;
        }
        put(new BoxGeometry(15,3,3),gold,0,38,69,node);
      });
    } else if (action === 'raincoat') {
      wear('Chest',node=>{
        const coat=put(new CylinderGeometry(30,51,50,40),0xe59c29,0,22,0,node);
        coat.scale.z=.95;
        const hem=put(new TorusGeometry(50.4,2.2,8,48),0xffd782,0,-3,0,node);
        hem.rotation.x=Math.PI/2;
        hem.scale.y=.95;
        for (const s of [-1,1]) {
          orb(0xf0ab36,24*s,12,34.6,8.5,8,3,node).rotation.y=.6*s;
        }
        for(let i=0;i<3;i++)orb(0x865236,0,5+i*10.5,45.6-i*4.2,2.9,2.9,1.8,node);
      });
    } else if (action === 'telescope') {
      wear('Head',node=>{
        const barrel=new Group();
        barrel.position.set(21,37,68);
        barrel.rotation.z=-.18;
        barrel.rotation.y=.98;
        node.add(barrel);
        for(const [r,z,h,color] of [[9,5,15,plum],[11,17,16,gold],[14,33,21,teal],[17,44,6,gold]]){
          put(new CylinderGeometry(r,r,h,22),color,0,0,z,barrel).rotation.x=Math.PI/2;
        }
        orb(0x214366,0,0,47,14,14,3,barrel);
        orb(0x8ad2e8,-3,5,50,5,3,.8,barrel);
      });
    } else if (action === 'garden') {
      put(new CylinderGeometry(21, 15, 29, 16),0xd07549,0,29,58);
      box(leaf,0,58,58,3,30,3);
      for(const s of [-1,1]) orb(s<0?leaf:0x80c757,11*s,62+s*6,58,14,6,6).rotation.z = .55*s;
      put(new CylinderGeometry(12, 12, 20, 16),teal,-49,75,62).rotation.z = -.6;
      box(teal,-32,72,62,18,5,4).rotation.z = -.34;
      if (pair) {group.scale.set(.67,.67,1);group.position.set(sign==='gemini'?14:-26,-3,0);}
      const drop = orb(0x64cdef,-22,62,65,2,4,2);
      update = t => { drop.position.y = 69 - (2*t%1)*23; };
    } else if (action === 'wallet') wallet(0, leaf);
    else if (action === 'calendar' || action === 'calculating' || action === 'reading') {
      box(paper,0,45,57,48,42,7);
      box(action === 'reading'?leaf:0xe25644,0,62,62,48,9,3);
      for (let i=0; i<8; i++) box(teal,(i%4-1.5)*10,i<4?49:37,62,6,5,3);
    } else if (action === 'shopping') {
      box(0xda9864,0,40,58,55,44,19);
      orb(leaf,-11,65,59,9,17,6).rotation.z = .6;
      orb(0xff6145,11,63,59,12,11,10);
      put(new TorusGeometry(11,2,6,18),paper,0,54,68);
    } else if (action === 'armor') {
      put(new OctahedronGeometry(33),0x7198b3,0,47,57).scale.z=.38;
      put(new OctahedronGeometry(16),gold,0,47,71).scale.z=.3;
    }
  };
  return {
    apply(action,t) {
      if (action !== previous) { build(action); previous = action; }
      update?.(t);
    },
    dispose: clear,
  };
}
