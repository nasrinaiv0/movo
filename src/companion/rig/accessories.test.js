import { Scene } from 'three';
import { clips } from './pose';
import { accessories } from './accessories';

test.each([...clips, 'sunny'])('first gesture succeeds on a cold stage and resources detach after %s', action => {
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
