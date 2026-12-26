import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import fs from 'fs';
import path from 'path';
import MovoGuide from './MovoGuide';
import { chapters, duration } from './guideTimeline.json';
import { closeTopBackLayer, pushBackLayer } from '../lib/backNavigation';

global.IS_REACT_ACT_ENVIRONMENT = true;
let host, root, video, onDone;
const find = selector => host.querySelector(selector);
const click = selector => act(() => find(selector).click());
const event = name => act(() => { video.dispatchEvent(new Event(name)); });
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  onDone = jest.fn();
  act(() => root.render(<MovoGuide onDone={onDone} />));
  video = find('video');
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.restoreAllMocks();
});

test('ships a chaptered MP4 with ordered captions and no completion UI', () => {
  const movie = fs.readFileSync(path.join(__dirname, '../../public', video.getAttribute('src')));
  expect(movie.toString('ascii', 4, 8)).toBe('ftyp');
  expect(movie.includes(Buffer.from('avc1'))).toBe(true);
  expect(movie.includes(Buffer.from('mp4a'))).toBe(true);
  expect(video.autoplay).toBe(false);
  expect(video.playsInline).toBe(true);
  expect(find('[role=progressbar], .gs-steps')).toBeNull();
  expect(chapters[0].start).toBe(0);
  let previous = -1;
  for (const chapter of chapters) {
    expect(chapter.steps[0].at).toBe(chapter.start);
    for (const step of chapter.steps) {
      expect(step.at).toBeGreaterThan(previous);
      expect(step.at).toBeLessThan(duration);
      expect(step.text.trim()).toBeTruthy();
      previous = step.at;
    }
  }
  for (const topic of ['Sample Bank', 'Linked bank account', 'Save the schedule', 'Add spending limit',
    'Custom subscription', 'Shortcuts', 'Google Pay connector', 'Customize Home', 'Change photo',
    'Change mascot', 'Home Currency', 'Country or region', 'MOVO never connects to your bank']) {
    expect(JSON.stringify(chapters)).toContain(topic);
  }
});

test('sound starts enabled and can be muted without losing the chapter', () => {
  expect(video.muted).toBe(false);
  click('[aria-label="Mute"]');
  click('[aria-label="Next"]');
  expect(video.muted).toBe(true);
  click('[aria-label="Turn sound on"]');
  expect(video.muted).toBe(false);
  expect(video.currentTime).toBe(chapters[1].start);
});

test('video time, chapter choices and seeking keep instructions synchronized', () => {
  event('loadedmetadata');
  expect(video.currentTime).toBe(0);
  click('[aria-label="Next"]');
  expect(video.currentTime).toBe(chapters[1].start);
  expect(find('#film-caption').textContent).toBe(chapters[1].steps[0].text);
  click('[aria-label="Previous"]');
  expect(video.currentTime).toBe(0);
  const select = find('select');
  act(() => { select.value = '4'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(video.currentTime).toBe(chapters[4].start);
  video.currentTime = chapters[4].steps[1].at;
  event('timeupdate');
  expect(find('#film-caption').textContent).toBe(chapters[4].steps[1].text);
  event('ended');
  expect(onDone).not.toHaveBeenCalled();
  expect(find('[aria-label="Next"]').disabled).toBe(true);
  jest.spyOn(video, 'play').mockResolvedValue();
  click('.film-actions .primary-button');
  expect(video.currentTime).toBe(0);
  expect(video.play).toHaveBeenCalled();
});

test('reading pauses playback and errors leave every chapter readable', () => {
  jest.spyOn(video, 'pause').mockImplementation(() => {});
  click('.film-read');
  expect(video.pause).toHaveBeenCalled();
  expect(find('ol').children).toHaveLength(chapters[0].steps.length);
  event('error');
  expect(find('video')).toBeNull();
  const select = find('select');
  act(() => { select.value = '1'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(find('ol').textContent).toContain('Linked bank account');
  click('.secondary-button');
  expect(find('video')).not.toBeNull();
});

test('the player releases detached streams after an error and after closing a retry', () => {
  jest.spyOn(HTMLMediaElement.prototype, 'networkState', 'get').mockReturnValue(HTMLMediaElement.NETWORK_LOADING);
  const load = jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  const source = video.getAttribute('src');
  jest.spyOn(video, 'pause').mockImplementation(() => {});
  click('.film-read');
  click('.film-read');
  click('.film-size');
  expect(video.getAttribute('src')).toBe(source);
  expect(load).not.toHaveBeenCalled();
  event('error');
  expect(video.hasAttribute('src')).toBe(false);
  expect(load).toHaveBeenCalledTimes(1);
  click('.secondary-button');
  const retry = find('video');
  expect(retry.getAttribute('src')).toBe(source);
  act(() => root.render(null));
  expect(retry.hasAttribute('src')).toBe(false);
  expect(load).toHaveBeenCalledTimes(2);
});

test('Strict Mode keeps the mounted recording available', () => {
  const source = video.getAttribute('src');
  act(() => root.render(<React.StrictMode><MovoGuide onDone={onDone} /></React.StrictMode>));
  expect(find('video').getAttribute('src')).toBe(source);
});

test('Done, Escape and device Back close the guide without advancing setup', () => {
  click('.film-header button:last-child');
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  act(() => { expect(closeTopBackLayer()).toBe(true); });
  expect(onDone).toHaveBeenCalledTimes(3);
});

test('only the recorded screen is framed and controls stay available outside it', () => {
  const screen = find('.film-screen');
  expect(screen.children).toHaveLength(1);
  expect(screen.firstElementChild).toBe(video);
  expect(video.width).toBe(828);
  expect(video.height).toBe(1768);
  expect(find('.film-header').contains(find('[aria-label="Mute"]'))).toBe(true);
  for (const selector of ['#film-caption', '[aria-label="Playback position"]', '.film-actions']) {
    expect(find('.film-controls').contains(find(selector))).toBe(true);
  }
});

test('the reader follows the current cue, seeks by timestamp and returns to a paused video', () => {
  jest.spyOn(video, 'pause').mockImplementation(() => {});
  click('[aria-label="Next"]');
  click('.film-read');
  const list = find('#film-steps');
  expect(find('.film-read').getAttribute('aria-controls')).toBe(list.id);
  expect(find('.film-read').getAttribute('aria-expanded')).toBe('true');
  expect(list.querySelector('[aria-current="step"]').textContent).toContain(chapters[1].steps[0].text);
  click('li:nth-child(3) button');
  expect(list.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
  expect(list.querySelector('[aria-current="step"]').textContent).toContain(chapters[1].steps[2].text);
  expect(video.currentTime).toBe(chapters[1].steps[2].at);
  click('.film-read');
  expect(find('ol')).toBeNull();
  expect(find('#film-caption').textContent).toBe(chapters[1].steps[2].text);
  expect(video.paused).toBe(true);
  expect(onDone).not.toHaveBeenCalled();
});

test('offline chapters and retries keep a chosen cue and mute setting, even after repeated errors', () => {
  click('[aria-label="Mute"]');
  event('error');
  expect(find('[role="status"]').textContent).toContain('Video unavailable');
  click('[aria-label="Next"]');
  click('li:nth-child(2) button');
  for (let i = 0; i < 2; i++) {
    click('.secondary-button');
    video = find('video');
    expect(video.muted).toBe(true);
    expect(video.autoplay).toBe(false);
    event('timeupdate'); // a reset to zero can arrive before metadata on a fresh media element
    event('loadedmetadata');
    expect(video.currentTime).toBe(chapters[1].steps[1].at);
    expect(find('#film-caption').textContent).toBe(chapters[1].steps[1].text);
    if (!i) event('error');
  }
  expect(onDone).not.toHaveBeenCalled();
});

test('keyboard focus wraps within the dialog and playback keys leave the reader alone', () => {
  const key = (name, reverse = false) => {
    const e = new KeyboardEvent('keydown', { key: name, shiftKey: reverse, bubbles: true, cancelable: true });
    act(() => { document.activeElement.dispatchEvent(e); });
    return e.defaultPrevented;
  };
  find('.film-read').focus();
  expect(key('Tab')).toBe(true);
  expect(document.activeElement).toBe(find('[aria-label="Mute"]'));
  expect(key('Tab', true)).toBe(true);
  expect(document.activeElement).toBe(find('.film-read'));
  key('ArrowRight');
  expect(video.currentTime).toBe(5);
  jest.spyOn(video, 'pause').mockImplementation(() => {});
  click('.film-read');
  expect(key('ArrowRight')).toBe(false);
  expect(video.currentTime).toBe(5);
});

test('slow playback, completion and replay signal real media state without finishing setup', () => {
  event('waiting');
  expect(find('.film-screen').getAttribute('aria-busy')).toBe('true');
  event('playing');
  expect(find('.film-screen').getAttribute('aria-busy')).toBe('false');
  const fullLength = find('.film-time > span:last-child').textContent;
  event('ended');
  expect(find('.film-time .film-finished[role="status"]').textContent).toContain('Done');
  expect(find('.film-time > span:first-child').textContent).toBe(fullLength);
  expect(find('.film-actions .primary-button svg').getAttribute('fill')).toBe('none');
  expect(find('.film-actions .primary-button').textContent).toBe('Replay');
  jest.spyOn(video, 'play').mockResolvedValue();
  click('.film-actions .primary-button');
  expect(find('.film-finished')).toBeNull();
  expect(onDone).not.toHaveBeenCalled();
});

test('compact player keeps the chapter, primary action and reader together', () => {
  expect(find('.film-header').textContent).toContain('Sample data');
  // Native select type-ahead matches the start of the option label.
  expect([...find('.film-chapters select').options].every((option, i) => option.text.startsWith(chapters[i].title))).toBe(true);
  expect(find('.film-chapters .film-number').textContent).toBe('1 / 16');
  expect(find('.film-actions .film-read').getAttribute('aria-label')).toBe('Read the steps');
  expect(find('.film-controls').textContent).not.toContain('Sample data');
});

test('Escape respects an overlay above the enlarged guide before restoring its controls', () => {
  click('[aria-label="Enlarge video"]');
  const release = pushBackLayer(jest.fn());
  const escape = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  try {
    escape();
    expect(find('.movo-film').dataset.expanded).toBe('true');
    expect(onDone).not.toHaveBeenCalled();
  } finally { release(); }
  escape();
  expect(find('.movo-film').dataset.expanded).not.toBe('true');
  expect(onDone).not.toHaveBeenCalled();
  escape();
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('video size changes in place and Back or Escape restores the controls before exiting', () => {
  click('[aria-label="Next"]');
  const enlarge = find('[aria-label="Enlarge video"]');
  act(() => enlarge.click());
  expect(find('.movo-film').dataset.expanded).toBe('true');
  expect(find('video')).toBe(video);
  expect(find('#film-caption').textContent).toBe(chapters[1].steps[0].text);
  expect(find('[aria-label="Playback position"]')).not.toBeNull();
  expect(find('.film-chapters')).toBeNull();
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  expect(find('.film-chapters select').value).toBe('1');
  act(() => enlarge.click());
  act(() => { expect(closeTopBackLayer()).toBe(true); });
  expect(find('.film-chapters select').value).toBe('1');
  expect(find('[aria-label="Enlarge video"]')).toBe(document.activeElement);
  expect(video.currentTime).toBe(chapters[1].start);
  expect(onDone).not.toHaveBeenCalled();
});

test('playback speed follows the video through reading and retry, with a fresh default next visit', () => {
  const select = find('.film-speed select');
  expect(select.value).toBe('1');
  act(() => { select.value = '0.75'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(video.playbackRate).toBe(0.75);
  jest.spyOn(video, 'pause').mockImplementation(() => {});
  click('.film-read');
  expect(find('.film-speed')).toBeNull();
  click('li:nth-child(2) button');
  click('.film-read');
  expect(find('.film-speed select').value).toBe('0.75');
  click('[aria-label="Enlarge video"]');
  event('error');
  expect(find('.movo-film').dataset.mode).toBe('offline');
  expect(find('.movo-film').dataset.expanded).not.toBe('true');
  click('.secondary-button');
  video = find('video');
  event('loadedmetadata');
  expect(video.playbackRate).toBe(0.75);
  expect(video.currentTime).toBe(chapters[0].steps[1].at);
  act(() => root.render(<MovoGuide key="new" onDone={onDone} />));
  expect(find('.film-speed select').value).toBe('1');
});

test('replay step seeks the current instruction, preserving the chapter and mute setting', () => {
  jest.spyOn(video, 'play').mockResolvedValue();
  click('[aria-label="Mute"]');
  const step = chapters[11].steps[8];
  video.currentTime = step.at + 1.5;
  event('timeupdate');
  click('[aria-label="Replay step"]');
  expect(video.currentTime).toBe(step.at);
  expect(video.play).toHaveBeenCalledTimes(1);
  expect(video.muted).toBe(true);
  expect(find('.film-chapters select').value).toBe('11');
  expect(find('#film-caption').textContent).toBe(step.text);
  expect(onDone).not.toHaveBeenCalled();
});

test('an early chapter choice survives an empty media timeline and metadata load', () => {
  click('[aria-label="Next"]');
  video.currentTime = 0;
  event('timeupdate');
  event('loadedmetadata');
  expect(video.currentTime).toBe(chapters[1].start);
  expect(find('.film-chapters select').value).toBe('1');
});
test.each(['iPhone Shortcuts', 'Google Pay on Android'])('opens %s at the right illustrated chapter, including offline', title => {
  act(() => root.render(<MovoGuide key={title} onDone={onDone} initialChapter={title} />));
  video = find('video');
  const chapter = chapters.find(item => item.title === title);
  expect(find('.film-chapters select').selectedIndex).toBe(chapters.indexOf(chapter));
  event('loadedmetadata');
  expect(video.currentTime).toBe(chapter.start);
  event('error');
  expect(find('.movo-film').dataset.mode).toBe('offline');
  expect(find('#film-steps').textContent).toContain(chapter.steps[0].text);
  expect(onDone).not.toHaveBeenCalled();
});
