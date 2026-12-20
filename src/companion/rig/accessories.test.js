import { Scene } from 'three';
import { makeSkin } from './mesh';
import { clips } from './pose';
import { accessories } from './accessories';

test.each(clips)('first gesture succeeds on a cold stage and resources detach after %s', action => {
  const scene = new Scene();
  const props = accessories(scene);
  for (const at of [0,.45,1.3,2.2]) {
    props.apply(action, at);
    scene.updateMatrixWorld();
    scene.traverse(object => expect(object.matrixWorld.elements.every(Number.isFinite)).toBe(true));
  }
  props.apply('happy', 0);
  props.dispose();
  expect(scene.children).toHaveLength(0);
});

test.each(['aries','gemini','pisces'])('weather gear follows every %s actor and detaches on action change', sign=>{
  const scene=new Scene();
  const rig=makeSkin(sign,{});
  scene.add(rig.mesh);
  const props=accessories(scene,sign,rig);
  for(const [key,part] of [['sunny','Head'],['telescope','Head'],['raincoat','Chest']]){
    props.apply(key,.4);
    const found=[];
    rig.mesh.traverse(obj=>{if(obj.name.startsWith('wear-'))found.push(obj);});
    expect(found.length).toBe(sign==='aries'?1:2);
    for(const [i,node] of found.entries()){
      expect(node.parent).toBe(rig.bones[rig.actors[i].prefix+part]);
      expect(node.scale.x).toBe(rig.actors[i].size);
    }
  }
  props.dispose();
  expect(rig.mesh.getObjectByName('wear-Chest')).toBeUndefined();
  rig.dispose();
});
