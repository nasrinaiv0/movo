import React, { useEffect, useRef, useState } from 'react';
import { castOf } from '../lib/galaxyCast';
import { Outfit } from './GalaxyPortrait';

const CELL = 512;
const LONGEST_FRAME = .1;       // seconds: after a hitch the character goes on, it does not jump ahead
const colour = (style, name, otherwise) => {
  const value = style.getPropertyValue(name).trim();
  return /^#[\da-f]{6}$/i.test(value) ? value : otherwise;
};

/** Loads the engine and the layers ahead of time, a moment after the screen has settled. */
export function useGalaxyCast(sign, wanted, delay = 400) {
  const [ready, setReady] = useState('');
  useEffect(() => {
    if (!wanted) return undefined;
    let current = true;
    const timer = setTimeout(() => castOf(sign.id).then(() => current && setReady(sign.id), () => {}), delay);
    return () => { current = false; clearTimeout(timer); };
  }, [sign.id, wanted, delay]);
  return !!wanted && ready === sign.id;
}

/** Puts the engine's character exactly over the still one, so that nobody sees one take over from the other. */
function standingOn(still, canvas, rig) {
  const place = still.getBoundingClientRect(), stage = canvas.getBoundingClientRect(), scale = place.width / CELL;
  const rest = place.left - stage.left + rig.feet * scale;
  return { width: stage.width, height: stage.height, figure: place.width, rest, ground: place.top - stage.top + rig.floor * scale,
    mirrored: rest > stage.width / 2, density: window.devicePixelRatio };
}

/**
 * A character in motion, drawn by the C++ engine (motion-engine/galaxy.cpp). Scene 0 is the endless chase of the mascot
 * sheet, scene 1 one lap of the plane round the character. `still` finds the drawing it stands in for. `onStart` comes with
 * the first picture; `onEnd` when the scene is over, or with `false` when this device cannot show it.
 */
export default function GalaxyPerformance({ sign, scene = 0, moving = true, still, onStart, onEnd }) {
  const canvas = useRef(null);
  const hat = useRef(null);
  const calls = useRef(null);
  const clock = useRef(0);
  const [stage, setStage] = useState(null);
  calls.current = { still, onStart, onEnd };

  useEffect(() => {
    const host = canvas.current;
    let current = true, opened;
    const fail = () => { if (current) calls.current.onEnd?.(false); };
    host.addEventListener('webglcontextlost', fail);
    castOf(sign.id).then(async ({ openGalaxyStage, ...cast }) => {
      if (!current) return;
      const style = getComputedStyle(host);
      opened = await openGalaxyStage(host, { ...cast, colours: {
        speck: colour(style, '--gx-speck', '#ffe09f'), second: colour(style, '--gx-second', '#e2aa58'), ink: '#2a1a3c' } });
      if (current) setStage({ ...opened, rig: cast.rig }); else opened.close();
    }).catch(fail);
    return () => {
      current = false;
      host.removeEventListener('webglcontextlost', fail);
      opened?.close();
    };
  }, [sign.id]);

  useEffect(() => {
    if (!stage || !moving) return undefined;
    const host = canvas.current;
    const setUp = () => { clock.current = 0; stage.begin({ scene, ...standingOn(calls.current.still(), host, stage.rig) }); };
    if (!clock.current) setUp();
    let size = host.clientWidth, before, frame, started = false;
    const draw = now => {
      if (host.clientWidth !== size) { size = host.clientWidth; setUp(); }
      clock.current += Math.min((now - (before ?? now)) / 1000, LONGEST_FRAME);
      before = now;
      stage.draw(clock.current);
      if (hat.current) hat.current.style.transform = `matrix(${Array.from(stage.facts.subarray(2, 8), v => v.toFixed(4)).join()})`;
      if (!started) { started = true; calls.current.onStart?.(); }
      if (scene && clock.current >= stage.facts[14]) calls.current.onEnd?.(true);
      else frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [stage, scene, moving]);

  return <span className="gx-performance" aria-hidden="true">
    <canvas ref={canvas} />
    <span className="gx-worn" ref={hat}><Outfit id={sign.id} pose="jump" /></span>
  </span>;
}
