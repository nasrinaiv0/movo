import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import fs from 'fs';
import path from 'path';
import MovoGuide from './MovoGuide';
import { chapters, duration } from './guideTimeline.json';
import { closeTopBackLayer } from '../lib/backNavigation';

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
