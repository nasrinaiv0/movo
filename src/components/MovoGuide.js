import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { MovoMark } from './MovoLogo';
import { isTopBackLayer, pushBackLayer } from '../lib/backNavigation';
import { canAnimate } from '../lib/motion';
import { openGuideGlass } from '../lib/nativeSheetGlass';
import { t as tr } from '../lib/i18n';
import timeline from './guideTimeline.json';

const { chapters, duration } = timeline;
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
const videoUrl = (process.env.PUBLIC_URL || '') + '/movo-guide-v3.mp4';
const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

// Keep a single row of controls at every text size. The accessible name
// stays on the button even when a translation only leaves room for the icon.
function ControlLabel({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const label = ref.current;
    const fit = () => {
      label.hidden = false;
      label.hidden = label.scrollWidth > label.clientWidth;
    };
    fit();
    // A label can also change its button's height. Only react to width and
    // finish measuring outside the browser's ResizeObserver delivery cycle.
    let width = label.parentElement.clientWidth;
    let frame;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      const next = label.parentElement.clientWidth;
      if (next === width) return;
      width = next;
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(fit);
    }) : null;
    observer?.observe(label.parentElement);
    window.addEventListener('resize', fit);
    document.fonts?.addEventListener?.('loadingdone', fit);
    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', fit);
      document.fonts?.removeEventListener?.('loadingdone', fit);
    };
  }, [children]);
  return <span ref={ref}>{children}</span>;
}

// The recording and the offline transcript use a single timeline. A chapter choice
// belongs to this visit only and never advances onboarding or writes financial data.
export default function MovoGuide({ onDone, firstLaunch = false, initialChapter }) {
  const start = chapters.find(item => item.title === initialChapter)?.start || 0;
  const dialog = useRef(null);
  const panel = useRef(null);
  const done = useRef(null);
  const selector = useRef(null);
  const sizeButton = useRef(null);
  const media = useRef(null);
  const steps = useRef(null);
  const readSwitch = useRef(null);
  const resume = useRef(start || null);
  const metadataLoaded = useRef(false);
  const opener = useRef(document.activeElement);
  const [seconds, setSeconds] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [muted, setMuted] = useState(firstLaunch);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(false);
  const [autoplay, setAutoplay] = useState(canAnimate);
  const [expanded, setExpanded] = useState(false);
  const [speed, setSpeed] = useState(1);
  const index = chapters.reduce((current, item, i) => item.start <= seconds ? i : current, 0);
  const chapter = chapters[index];
  const cue = chapter.steps.reduce((current, step) => step.at <= seconds ? step : current);
  const ended = seconds >= duration;
  const reader = reading || failed;

  useLayoutEffect(() => openGuideGlass({ guide: dialog.current, controls: panel.current }), []);

  function seek(time) {
    const next = Math.min(duration, Math.max(0, time));
    const video = media.current;
    // A chapter can be selected before the browser has loaded the timeline.
    // Keep that choice through any initial timeupdate reporting zero.
    if (video) {
      if (!metadataLoaded.current) resume.current = next;
      video.currentTime = next;
    }
    setSeconds(next);
  }
  function jumpToChapter(next) {
    seek(chapters[next].start);
  }
  function playFrom(time) {
    const video = media.current;
    if (time !== undefined) seek(time);
    if (video.paused) video.play()?.catch(() => setPlaying(false));
  }
  function toggle() {
    const video = media.current;
    if (!video.paused) { video.pause(); return; }
    playFrom(ended ? 0 : undefined);
  }
  function changeSpeed(event) {
    const rate = Number(event.target.value);
    media.current.playbackRate = rate;
    setSpeed(rate);
  }
  function retry() {
    // An empty media element can report time zero before it has a seekable timeline.
    resume.current = seconds;
    setBuffering(true);
    setAutoplay(false);
    setReading(false);
    setFailed(false);
    selector.current?.focus({ preventScroll: true });
  }
  function read() {
    if (!reading) {
      media.current.pause();
      setAutoplay(false);
    }
    setReading(!reading);
    window.requestAnimationFrame(() => readSwitch.current?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    // A removed video can keep downloading until garbage collection. Release
    // each stream on dismissal or failure, including a replacement after Retry.
    const video = media.current;
    if (!video) return undefined;
    return () => {
      if (video.isConnected) return; // Strict Mode can replay effects on a live player.
      video.removeAttribute('src');
      if (video.networkState !== HTMLMediaElement.NETWORK_EMPTY) video.load();
    };
  }, [failed]);

  useLayoutEffect(() => {
    const previous = opener.current;
    done.current.focus({ preventScroll: true });
    return () => {
      // Welcome is remounted after closing. Help and Settings keep their trigger in place.
      window.requestAnimationFrame(() => {
        if (firstLaunch || document.querySelector('.movo-film')) return;
        const active = document.activeElement;
        if (active !== document.body && !active?.matches('.movo-intro')) return;
        const target = previous?.isConnected && previous !== document.body
          ? previous : document.querySelector('.intro-play');
        if (target && !target.closest('[inert], [aria-hidden="true"]')) target.focus();
      });
    };
  }, [firstLaunch]);

  useLayoutEffect(() => {
    if (reader && steps.current) {
      const current = steps.current.querySelector('[aria-current="step"]');
      if (current) {
        const list = steps.current;
        if (current.offsetTop < list.scrollTop || current.offsetTop + current.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = Math.max(0, current.offsetTop - (list.clientHeight - current.offsetHeight) / 2);
        }
      }
    }
    if (failed && document.activeElement === document.body) selector.current?.focus({ preventScroll: true });
  }, [reader, failed, cue]);

  useEffect(() => {
    const back = () => {
      if (!expanded) { onDone(); return; }
      setExpanded(false);
      sizeButton.current?.focus({ preventScroll: true });
    };
    const close = pushBackLayer(back);
    const hide = () => { if (document.hidden) media.current?.pause(); };
    const key = e => {
      if (!isTopBackLayer(close) || e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); back(); return; }
      if (e.key === 'Tab') {
        const controls = dialog.current.querySelectorAll('button:enabled, select:enabled, input:enabled');
        const first = controls[0], last = controls[controls.length - 1];
        if (document.activeElement === (e.shiftKey ? first : last) || !dialog.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
        return;
      }
      if (!media.current || reader || ['INPUT', 'SELECT'].includes(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        seek(media.current.currentTime + (e.key === 'ArrowRight' ? 5 : -5));
      }
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', key);
    return () => {
      close();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', key);
    };
  }, [onDone, reader, expanded]);

  const readButton = <button type="button" ref={readSwitch} className="link-button film-read" dir="auto"
    aria-label={reading ? tr('Watch the video tutorial') : tr('Read the steps')} title={reading ? undefined : tr('Read the steps')}
    aria-controls={reader ? 'film-steps' : undefined} aria-expanded={reader} onClick={read}>
    <Icon name={reading ? 'play' : 'book'} size={18} />
    {reading ? tr('Watch the video tutorial') : <ControlLabel>{tr('Steps')}</ControlLabel>}
  </button>;
  const playLabel = playing ? tr('Pause') : ended ? tr('Replay') : tr('Play');
  const playButton = <button type="button" className="primary-button" dir="auto" aria-label={playLabel} onClick={toggle}>
    <Icon name={playing ? 'pause' : ended ? 'refresh' : 'play'} filled={!playing && !ended} size={16} />
    <ControlLabel>{playLabel}</ControlLabel>
  </button>;
  const sizeLabel = expanded ? tr('Restore video size') : tr('Enlarge video');

  return <div className="movo-film" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="film-title"
    data-mode={failed ? 'offline' : reader ? 'read' : 'watch'} data-expanded={expanded || undefined} data-no-edge-swipe>
    <div className="film-layout">
      <header className="film-header">
        <MovoMark size={24} />
        <div className="film-identity">
          <h2 id="film-title">{tr('MOVO guide')}</h2>
          <div className="film-meta">{tr('Sample data')} · <span lang="en">English</span></div>
        </div>
        {!reader && <button type="button" className="link-button film-sound"
          aria-label={muted ? tr('Turn sound on') : tr('Mute')} onClick={() => setMuted(!muted)}>
          <Icon name={muted ? 'speakerOff' : 'speaker'} size={19} />
        </button>}
        {!reader && <button type="button" ref={sizeButton} className="link-button film-size" onClick={() => setExpanded(!expanded)}
          aria-label={sizeLabel} title={sizeLabel}>
          <Icon name={expanded ? 'shrink' : 'enlarge'} size={19} />
        </button>}
        <button type="button" className={firstLaunch ? 'film-start' : 'link-button'} ref={done} onClick={onDone}>
          {firstLaunch ? <span>{tr('Get started')}</span> : tr('Done')}
        </button>
      </header>
      <div className="film-screen" aria-busy={!failed && buffering}>
        {failed ? <div role="status">
          <p>{tr('Video unavailable. Read the steps below or try again.')}</p>
          <button type="button" className="secondary-button" onClick={retry}><Icon name="refresh" size={16} />{tr('Try again')}</button>
        </div> : <video src={videoUrl} width={828} height={1768} muted={muted} playsInline autoPlay={autoplay} preload="auto" ref={media}
          aria-label={tr('MOVO guide')} aria-describedby={reader ? 'film-steps' : 'film-caption'} disablePictureInPicture
          onLoadedMetadata={e => {
            metadataLoaded.current = true;
            e.currentTarget.playbackRate = speed;
            if (resume.current !== null) {
              e.currentTarget.currentTime = resume.current;
              resume.current = null;
            }
          }}
          onTimeUpdate={e => { if (resume.current === null) setSeconds(e.currentTarget.currentTime); }}
          onWaiting={() => setBuffering(true)} onCanPlay={() => setBuffering(false)}
          onLoadedData={() => setBuffering(false)} onPlaying={() => setBuffering(false)}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setBuffering(false); setSeconds(duration); }}
          onError={() => {
            metadataLoaded.current = false;
            setExpanded(false);
            setFailed(true);
            setPlaying(false);
            setBuffering(false);
          }} />}
      </div>
      <section className="film-controls" ref={panel} aria-label={tr('Chapters')}>
        {!expanded && <label className="film-chapters">
          <span className="film-number" aria-hidden="true" dir="ltr">{index + 1} / {chapters.length}</span>
          <span aria-hidden="true">{tr(chapter.title)}</span>
          <select ref={selector} aria-label={tr('Chapters')} value={index} onChange={e => jumpToChapter(Number(e.target.value))}>
            {chapters.map((item, i) => <option key={item.start} value={i}>{tr(item.title)} · {clock(item.start)}</option>)}
          </select>
          <Icon name="down" size={18} />
        </label>}
        {reader ? <ol id="film-steps" ref={steps} lang="en" dir="ltr">
          {chapter.steps.map(step => <li key={step.at}>
            <button type="button" aria-current={cue === step ? 'step' : undefined} onClick={() => seek(step.at)}>
              <time dateTime={'PT' + step.at + 'S'}>{clock(step.at)}</time><span>{step.text}</span>
            </button>
          </li>)}
        </ol> : <>
          <div className="film-cue">
            <p id="film-caption" lang="en" dir="ltr" aria-live={playing ? 'off' : 'polite'}><span key={cue.at}>{cue.text}</span></p>
            {!expanded && <button type="button" aria-label={tr('Replay step')} title={tr('Replay step')} onClick={() => playFrom(cue.at)}>
              <Icon name="replayStep" size={17} />
            </button>}
          </div>
          <div className="film-time" dir="ltr">
            {expanded && playButton}
            <span>{clock(seconds)}</span>
            <input style={{ '--played': (100 * seconds / duration) + '%' }} aria-label={tr('Playback position')} type="range" min="0" max={duration} step="0.05" value={seconds}
              aria-valuetext={clock(seconds)} onChange={e => seek(Number(e.target.value))} />
            {ended ? <span className="film-finished" role="status" title={tr('Done')}>
              <Icon name="check" size={18} />
              <span className="sr-only">{tr('MOVO guide')} · {tr('Done')}</span>
            </span> : <span>{clock(duration)}</span>}
          </div>
        </>}
        {!expanded && <div className="film-actions" dir="ltr">
          {!reader && <label className="film-speed" title={tr('Playback speed')}>
            <span aria-hidden="true">{speed}×</span>
            <select value={speed} onChange={changeSpeed} aria-label={tr('Playback speed')}>
              {speeds.map(rate => <option value={rate} key={rate}>{rate}×</option>)}
            </select>
          </label>}
          <button type="button" aria-label={tr('Previous')} disabled={!index} onClick={() => jumpToChapter(index - 1)}><Icon name="back" size={20} /></button>
          {failed ? <span className="film-reader-label" dir="auto"><Icon name="book" size={16} />{tr('Read the steps')}</span>
            : reading ? readButton : playButton}
          <button type="button" aria-label={tr('Next')} disabled={index === chapters.length - 1} onClick={() => jumpToChapter(index + 1)}><Icon name="chevron" size={20} /></button>
          {!reader && readButton}
        </div>}
      </section>
    </div>
  </div>;
}
