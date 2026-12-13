import React, { useEffect, useRef } from 'react';
import blinkAtlas from '../assets/plush-zodiac/blink-atlas.webp';
import atlas from '../assets/plush-zodiac/blink-atlas.json';

const { width, height, frames } = atlas;

const PORTRAIT_SIZE = 320;
const percent = (part, whole) => `${part / whole * 100}%`;

export default function PlushBlink({ sign, expression, angry = false, blink = true }) {
  const layerRef = useRef(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return undefined;
    let inView = typeof IntersectionObserver === 'undefined';
    const sync = () => { layer.dataset.blinkActive = String(inView && !document.hidden); };
    const observer = inView ? null : new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      sync();
    }, { threshold: 0.25 });
    observer?.observe(layer);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [sign, expression]);

  // Happy portraits already show closed, smiling eyes.
  const eyes = frames[sign]?.[expression];
  if (!eyes) return null;

  return <span className="plush-blink-layer" ref={layerRef} aria-hidden="true">
    {angry && eyes.map(([x, y, w, h], i) => <span key={i} className="plush-flush" style={{
      left: percent(x - w*.85, PORTRAIT_SIZE), top: percent(y - h*.95, PORTRAIT_SIZE),
      width: percent(w*2.7, PORTRAIT_SIZE), height: percent(h*2.95, PORTRAIT_SIZE),
    }} />)}
    {blink && eyes.map(([x, y, w, h, atlasX, atlasY, stagger]) => <span className="plush-blink-eye" key={atlasX + ':' + atlasY}
      style={{
        left: percent(x, PORTRAIT_SIZE), top: percent(y, PORTRAIT_SIZE),
        width: percent(w, PORTRAIT_SIZE), height: percent(h, PORTRAIT_SIZE),
        backgroundImage: `url("${blinkAtlas}")`,
        backgroundSize: `${percent(width, w)} ${percent(height, h)}`,
        backgroundPosition: `${percent(atlasX, width - w)} ${percent(atlasY, height - h)}`,
        animationDelay: stagger ? '.16s' : undefined,
      }} />)}
  </span>;
}
