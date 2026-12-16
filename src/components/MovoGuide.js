import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { MovoMark } from './MovoLogo';
import { isTopBackLayer, pushBackLayer } from '../lib/backNavigation';
import { canAnimate } from '../lib/motion';
import { t as tr } from '../lib/i18n';
import timeline from './guideTimeline.json';

const { chapters, duration } = timeline;
const videoUrl = (process.env.PUBLIC_URL || '') + '/movo-guide-v3.mp4';
const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

// The recording and the offline transcript use a single timeline. A chapter choice
// belongs to this visit only and never advances onboarding or writes financial data.
export default function MovoGuide({ onDone }) {
  const dialog = useRef(null);
  const done = useRef(null);
  const selector = useRef(null);
  const media = useRef(null);
  const steps = useRef(null);
  const readSwitch = useRef(null);
  const resume = useRef(null);
  const opener = useRef(document.activeElement);
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(false);
  const [retried, setRetried] = useState(false);
  const index = chapters.reduce((current, item, i) => item.start <= seconds ? i : current, 0);
  const chapter = chapters[index];
  const cue = chapter.steps.reduce((current, step) => step.at <= seconds ? step : current);
  const ended = seconds >= duration;
  const reader = reading || failed;

  function seek(time) {
    const next = Math.min(duration, Math.max(0, time));
    if (media.current) media.current.currentTime = next;
    if (resume.current !== null) resume.current = next;
    setSeconds(next);
  }
  function jumpToChapter(next) {
    seek(chapters[next].start);
  }
  function toggle() {
    const video = media.current;
    if (!video.paused) { video.pause(); return; }
    if (ended) seek(0);
    video.play()?.catch(() => setPlaying(false));
  }
  function retry() {
    // An empty media element can report time zero before it has a seekable timeline.
    resume.current = seconds;
    setBuffering(true);
    setRetried(true);
    setReading(false);
    setFailed(false);
    selector.current?.focus({ preventScroll: true });
  }
  function read() {
    if (!reading) media.current.pause();
    setReading(!reading);
    window.requestAnimationFrame(() => readSwitch.current?.focus({ preventScroll: true }));
  }

  useLayoutEffect(() => {
    const previous = opener.current;
    done.current.focus({ preventScroll: true });
    return () => {
      // Welcome is remounted after closing. Help and Settings keep their trigger in place.
      window.requestAnimationFrame(() => {
        if (document.querySelector('.movo-film')) return;
        const active = document.activeElement;
        if (active !== document.body && !active?.matches('.movo-intro')) return;
        const target = previous?.isConnected && previous !== document.body
          ? previous : document.querySelector('.intro-play');
        if (target && !target.closest('[inert], [aria-hidden="true"]')) target.focus();
      });
    };
  }, []);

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
    const close = pushBackLayer(onDone);
    const hide = () => { if (document.hidden) media.current?.pause(); };
    const key = e => {
      if (!isTopBackLayer(close) || e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); onDone(); return; }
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
  }, [onDone, reader]);

  const readButton = <button type="button" ref={readSwitch} className="link-button film-read" dir="auto"
    aria-controls={reader ? 'film-steps' : undefined} aria-expanded={reader} onClick={read}>
    <Icon name={reading ? 'play' : 'book'} size={16} />
    {reading ? tr('Watch the video tutorial') : tr('Read the steps')}
  </button>;

  return <div className="movo-film" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="film-title"
    data-mode={failed ? 'offline' : reader ? 'read' : 'watch'} data-no-edge-swipe>
    <div className="film-layout">
      <header className="film-header">
        <MovoMark size={24} />
        <h2 id="film-title">{tr('MOVO guide')}</h2>
        {!reader && <button type="button" className="link-button film-sound"
          aria-label={muted ? tr('Turn sound on') : tr('Mute')} onClick={() => setMuted(!muted)}>
          <Icon name={muted ? 'speakerOff' : 'speaker'} size={19} />
        </button>}
        <button type="button" className="link-button" ref={done} onClick={onDone}>{tr('Done')}</button>
      </header>
      <div className="film-screen" aria-busy={!failed && buffering}>
        {failed ? <div role="status">
          <p>{tr('Video unavailable. Read the steps below or try again.')}</p>
          <button type="button" className="secondary-button" onClick={retry}><Icon name="refresh" size={16} />{tr('Try again')}</button>
        </div> : <video src={videoUrl} width={828} height={1768} muted={muted} playsInline autoPlay={!retried && canAnimate()} preload="auto" ref={media}
          aria-label={tr('MOVO guide')} aria-describedby={reader ? 'film-steps' : 'film-caption'} disablePictureInPicture
          onLoadedMetadata={e => {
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
          onError={() => { setFailed(true); setPlaying(false); setBuffering(false); }} />}
      </div>
      <section className="film-controls" aria-label={tr('Chapters')}>
        <div className="film-meta">
          <span>{tr('Sample data')} · English</span>
          <span className="film-number" dir="ltr">{index + 1} / {chapters.length}</span>
        </div>
        <label className="film-chapters">
          <span aria-hidden="true">{tr(chapter.title)}</span>
          <select ref={selector} aria-label={tr('Chapters')} value={index} onChange={e => jumpToChapter(Number(e.target.value))}>
            {chapters.map((item, i) => <option key={item.start} value={i}>{tr(item.title)}</option>)}
          </select>
          <Icon name="down" size={18} />
        </label>
        {reader ? <ol id="film-steps" ref={steps} lang="en" dir="ltr">
          {chapter.steps.map(step => <li key={step.at}>
            <button type="button" aria-current={cue === step ? 'step' : undefined} onClick={() => seek(step.at)}>
              <time dateTime={'PT' + step.at + 'S'}>{clock(step.at)}</time><span>{step.text}</span>
            </button>
          </li>)}
        </ol> : <>
          <p id="film-caption" lang="en" dir="ltr" aria-live={playing ? 'off' : 'polite'}><span key={cue.at}>{cue.text}</span></p>
          <div className="film-time" dir="ltr">
            <span>{clock(seconds)}</span>
            <input style={{ '--played': (100 * seconds / duration) + '%' }} aria-label={tr('Playback position')} type="range" min="0" max={duration} step="0.05" value={seconds}
              aria-valuetext={clock(seconds)} onChange={e => seek(Number(e.target.value))} />
            <span>{clock(duration)}</span>
          </div>
          {ended && <div className="film-finished" role="status"><Icon name="check" size={16} />{tr('MOVO guide')} · {tr('Done')}</div>}
        </>}
        <div className="film-actions" dir="ltr">
          <button type="button" aria-label={tr('Previous')} disabled={!index} onClick={() => jumpToChapter(index - 1)}><Icon name="back" size={20} /></button>
          {failed ? <span className="film-reader-label" dir="auto"><Icon name="book" size={16} />{tr('Read the steps')}</span>
            : reading ? readButton : <button type="button" className="primary-button" dir="auto" onClick={toggle}>
              <Icon name={playing ? 'pause' : ended ? 'refresh' : 'play'} size={16} />
              {playing ? tr('Pause') : ended ? tr('Replay') : tr('Play')}
            </button>}
          <button type="button" aria-label={tr('Next')} disabled={index === chapters.length - 1} onClick={() => jumpToChapter(index + 1)}><Icon name="chevron" size={20} /></button>
        </div>
        {!reader && readButton}
      </section>
    </div>
  </div>;
}
