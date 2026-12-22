import React, { useEffect, useRef } from 'react';
import { canAnimate } from '../lib/motion';
import { WELCOME_CARDS, welcomeCardPose } from '../lib/welcomeCards';

// Both renderers use the same clock and prints. Keep the flat deck ready for
// low-power devices, delayed WebGL startup and context loss during a turn.
export default function JadeCards({ animated = true }) {
  const host = useRef(null);
  useEffect(() => {
    const node = host.current;
    if (!animated || !canAnimate() || navigator.connection?.saveData) return undefined;
    const prints = [...node.querySelectorAll('img')];
    const player = node.closest('.intro-art')?.querySelector('video');
    const media = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = !window.IntersectionObserver;
    let disposed = false, started = false, active = false;
    let scene, timer, frame, start = performance.now(), elapsed = 0, followReel = true;
    const flat = ({ index, turn }) => {
      prints.forEach((img, i) => {
        if (img.hidden !== (i !== index)) img.hidden = i !== index;
        if (!img.hidden) img.style.transform = 'rotateY(' + turn + 'rad)';
      });
    };
    const release = () => {
      node.classList.remove('jade-ready');
      scene?.dispose();
      scene = null;
      flat(welcomeCardPose(elapsed));
    };
    const cancel = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
    const draw = () => {
      if (!active) return;
      cancel();
      const now = performance.now();
      const synced = followReel && player?.dataset.playing === 'true';
      if (synced) {
        const position = player.currentTime * 1000;
        // Some WebKit players loop early, while Silver is still face-on.
        // Keep the last clock origin so the turn completes before Gold appears.
        if (player.loop && !player.paused && position < elapsed &&
            welcomeCardPose(position).index === 0 && welcomeCardPose(elapsed).index !== 0) {
          followReel = false;
        } else {
          start = now - position;
        }
      }
      elapsed = now - start;
      const pose = welcomeCardPose(elapsed);
      if (scene) scene.setPose(pose);
      else flat(pose);
      if (synced && player.paused) return;
      // The print is stationary for most of a beat. Sleep until the turn.
      if (pose.hold > 32) timer = setTimeout(draw, pose.hold - 16);
      else frame = requestAnimationFrame(draw);
    };
    const update = () => {
      const wasActive = active;
      active = !disposed && visible && !document.hidden && canAnimate() && !navigator.connection?.saveData;
      if (!active) {
        cancel();
        scene?.setActive(false);
        if (!canAnimate() || navigator.connection?.saveData) { elapsed = 0; release(); }
        return;
      }
      if (!wasActive) start = performance.now() - elapsed;
      scene?.setActive(true);
      draw();
      if (started || !window.WebGL2RenderingContext) return;
      started = true;
      Promise.all([import('../lib/jadeScene'), ...prints.map(img => img.decode?.())]).then(([{ mountJadeScene }]) => {
        if (!active) { started = false; return; }
        scene = mountJadeScene(node, release, prints);
        scene.setPose(welcomeCardPose(elapsed));
        scene.setActive(true);
      }).catch(() => { if (!disposed) release(); });
    };
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer?.observe(node);
    const preference = new MutationObserver(update);
    preference.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    media?.addEventListener?.('change', update);
    navigator.connection?.addEventListener?.('change', update);
    document.addEventListener('visibilitychange', update);
    player?.addEventListener('playing', draw);
    player?.addEventListener('seeked', draw);
    update();
    return () => {
      disposed = true;
      active = false;
      cancel();
      observer?.disconnect();
      preference.disconnect();
      media?.removeEventListener?.('change', update);
      navigator.connection?.removeEventListener?.('change', update);
      document.removeEventListener('visibilitychange', update);
      player?.removeEventListener('playing', draw);
      player?.removeEventListener('seeked', draw);
      elapsed = 0;
      release();
    };
  }, [animated]);
  return <span className="jade-cards" ref={host} aria-hidden="true">
    <span className="intro-card">
      {WELCOME_CARDS.map(({ name, src }, i) =>
        <img key={name} src={src} alt="" hidden={i !== 0} data-finish={name} />)}
    </span>
  </span>;
}
