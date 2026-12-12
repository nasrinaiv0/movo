import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { MovoMark } from './MovoLogo';
import { pushBackLayer } from '../lib/backNavigation';
import { canAnimate } from '../lib/motion';
import { t as tr } from '../lib/i18n';
import timeline from './guideTimeline.json';

const { chapters, duration } = timeline;
const videoUrl = (process.env.PUBLIC_URL || '') + '/movo-guide-v2.mp4';
const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

// The film and its cue times come from the same recorded frames. The media clock
// also drives captions when playback stalls, changes speed or seeks.
export default function MovoGuide({ onDone }) {
  const media = useRef(null);
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState(false);
  const index = chapters.reduce((current, item, i) => item.start <= seconds ? i : current, 0);
  const chapter = chapters[index];
  const cue = chapter.steps.reduce((current, step) => step.at <= seconds ? step : current);
  // A chapter can cross several pages. Only animate the marked cuts, not each instruction.
  const page = chapter.steps.reduce((start, step) =>
    step.pageChange && step.at <= seconds ? step.at : start, chapter.start);
  useEffect(() => {
    if (!canAnimate() || !media.current) return undefined;
    const zoom = media.current.animate?.([
      { transform: 'scale(1)' },
      { transform: 'scale(1.055)', offset: 0.4 },
      { transform: 'scale(1)' },
    ], { duration: 920, easing: 'ease-in-out' });
    return () => zoom?.cancel();
  }, [page]);

  const ended = seconds >= duration;

  function seek(time) {
    const next = Math.min(duration, Math.max(0, time));
    if (media.current) media.current.currentTime = next;
    setSeconds(next);
  }
  function jumpToChapter(next) {
    seek(chapters[next].start);
  }
  function toggle() {
    const video = media.current;
    if (!video.paused) { video.pause(); return; }
    if (ended) seek(0);
    setReading(false);
    video.play()?.catch(() => setPlaying(false));
  }

  useEffect(() => {
    const close = pushBackLayer(onDone);
    const hide = () => { if (document.hidden) media.current?.pause(); };
    const key = e => {
      if (e.key === 'Escape') { onDone(); return; }
      if (!media.current || ['INPUT', 'SELECT'].includes(e.target.tagName)) return;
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
  }, [onDone]);

  return <div className="movo-film" role="dialog" aria-modal="true" aria-labelledby="film-title" data-no-edge-swipe>
    <div className="film-layout">
      <header className="film-header">
        <MovoMark size={21} />
        <h2 id="film-title">{tr('MOVO guide')}</h2>
        {!failed && <button type="button" className="link-button"
          aria-label={muted ? tr('Turn sound on') : tr('Mute')} onClick={() => setMuted(!muted)}>
          <Icon name={muted ? 'speakerOff' : 'speaker'} size={19} />
        </button>}
        <button type="button" className="link-button" autoFocus onClick={onDone}>{tr('Done')}</button>
      </header>
      <div className="film-screen">
        {failed ? <div role="status">
          <p>{tr('Video unavailable. Read the steps below or try again.')}</p>
          <button type="button" className="secondary-button" onClick={() => { setReading(false); setSeconds(0); setFailed(false); }}>{tr('Try again')}</button>
        </div> : <video src={videoUrl} muted={muted} playsInline autoPlay={canAnimate()} preload="auto" ref={media}
          aria-label={tr('MOVO guide')} aria-describedby="film-caption" disablePictureInPicture
          onTimeUpdate={e => setSeconds(e.currentTarget.currentTime)}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setSeconds(duration); }}
          onError={() => { setFailed(true); setPlaying(false); }} />}
      </div>
      <section className="film-controls">
        <div className="film-meta">
          <span>{tr('Sample data')} · English</span>
          <span dir="ltr">{index + 1} / {chapters.length}</span>
        </div>
        <label className="film-chapters">
          <select aria-label={tr('Chapters')} value={index} onChange={e => jumpToChapter(Number(e.target.value))}>
            {chapters.map((item, i) => <option key={item.start} value={i}>{tr(item.title)}</option>)}
          </select>
          <Icon name="down" size={18} />
        </label>
        {!failed && <>
          <p id="film-caption" lang="en" dir="ltr" aria-live={playing ? 'off' : 'polite'}><span key={cue.at}>{cue.text}</span></p>
          <div className="film-time" dir="ltr">
            <span>{clock(seconds)}</span>
            <input style={{ '--played': (100 * seconds / duration) + '%' }} aria-label={tr('Playback position')} type="range" min="0" max={duration} step="0.05" value={seconds}
              aria-valuetext={clock(seconds)} onChange={e => seek(Number(e.target.value))} />
            <span>{clock(duration)}</span>
          </div>
          <div className="film-actions" dir="ltr">
            <button type="button" aria-label={tr('Previous')} disabled={!index} onClick={() => jumpToChapter(index - 1)}><Icon name="back" size={20} /></button>
            <button type="button" className="primary-button" onClick={toggle}>
              <Icon name={playing ? 'pause' : ended ? 'refresh' : 'play'} size={16} />
              {playing ? tr('Pause') : ended ? tr('Replay') : tr('Play')}
            </button>
            <button type="button" aria-label={tr('Next')} disabled={index === chapters.length - 1} onClick={() => jumpToChapter(index + 1)}><Icon name="chevron" size={20} /></button>
          </div>
          <button type="button" className="link-button film-read" aria-expanded={reading} onClick={() => {
            if (!reading) media.current.pause();
            setReading(!reading);
          }}>{tr('Read the steps')}</button>
        </>}
        {(reading || failed) && <ol lang="en" dir="ltr">{chapter.steps.map(step => <li key={step.at}>{step.text}</li>)}</ol>}
      </section>
    </div>
  </div>;
}
