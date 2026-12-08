import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MovoGuide from './MovoGuide';
import GettingStarted, { gettingStartedSteps } from './GettingStarted';
import { WELCOME_SLIDES, FEATURE_SLIDES } from './guideSlides';

global.IS_REACT_ACT_ENVIRONMENT = true;

function mount(node) {
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return { host, root, done: () => { act(() => root.unmount()); host.remove(); } };
}
const button = (host, label) => Array.from(host.querySelectorAll('button')).find(b => b.textContent === label || b.getAttribute('aria-label') === label);

describe('MOVO guide (owner, 2026-12-07)', () => {
  test('welcome deck: Next walks every slide, Back returns, the last slide ends with Get started', () => {
    const onDone = jest.fn();
    const { host, done } = mount(<MovoGuide deck="welcome" onDone={onDone} />);
    expect(host.querySelector('h2').textContent).toBe(WELCOME_SLIDES[0].title);
    expect(button(host, 'Back').disabled).toBe(true);
    act(() => button(host, 'Next').click());
    expect(host.querySelector('h2').textContent).toBe(WELCOME_SLIDES[1].title);
    act(() => button(host, 'Back').click());
    expect(host.querySelector('h2').textContent).toBe(WELCOME_SLIDES[0].title);
    for (let i = 1; i < WELCOME_SLIDES.length; i += 1) act(() => button(host, 'Next').click());
    expect(host.querySelector('h2').textContent).toBe(WELCOME_SLIDES[WELCOME_SLIDES.length - 1].title);
    expect(button(host, 'Skip')).toBeUndefined();
    expect(host.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe(String(WELCOME_SLIDES.length));
    expect(onDone).not.toHaveBeenCalled();
    act(() => button(host, 'Get started').click());
    expect(onDone).toHaveBeenCalledTimes(1);
    done();
  });

  test('Skip, Escape and the arrow keys; the features deck ends with Done', () => {
    const onDone = jest.fn();
    const { host, done } = mount(<MovoGuide deck="features" onDone={onDone} />);
    expect(host.querySelector('h2').textContent).toBe(FEATURE_SLIDES[0].title);
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
    expect(host.querySelector('h2').textContent).toBe(FEATURE_SLIDES[1].title);
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' })));
    expect(host.querySelector('h2').textContent).toBe(FEATURE_SLIDES[0].title);
    act(() => button(host, 'Skip').click());
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(onDone).toHaveBeenCalledTimes(2);
    for (let i = 1; i < FEATURE_SLIDES.length; i += 1) act(() => button(host, 'Next').click());
    expect(button(host, 'Done')).toBeDefined();
    done();
  });

  test('slides are drawn in code: no images, and every slide has an illustration', () => {
    const { host, done } = mount(<MovoGuide deck="features" onDone={() => {}} />);
    for (let i = 0; i < FEATURE_SLIDES.length; i += 1) {
      expect(host.querySelector('.guide-art')).not.toBeNull();
      expect(host.querySelector('.movo-guide img')).toBeNull();
      if (i < FEATURE_SLIDES.length - 1) act(() => button(host, 'Next').click());
    }
    done();
  });
});

describe('Get started checklist (owner, 2026-12-07)', () => {
  test('steps tick themselves off from the person’s own records', () => {
    const none = gettingStartedSteps({});
    expect(none.map(s => [s.id, s.done])).toEqual([['bank', false], ['card', false], ['log', false], ['explore', false]]);
    const some = gettingStartedSteps({
      accounts: [{ id: 'a', account_type: 'bank' }, { id: 'b', account_type: 'card', is_archived: true }],
      transactions: [{ id: 't' }],
      prefs: { guideExplored: true },
    });
    expect(some.map(s => [s.id, s.done])).toEqual([['bank', true], ['card', false], ['log', true], ['explore', true]]);
  });

  test('shows progress, opens each step, hides on request and disappears when complete', () => {
    const onStep = jest.fn(); const onHide = jest.fn();
    const steps = gettingStartedSteps({ accounts: [{ id: 'a', account_type: 'bank' }] });
    const { host, root, done } = mount(<GettingStarted steps={steps} onStep={onStep} onHide={onHide} />);
    expect(host.textContent).toContain('Get started with MOVO');
    expect(host.textContent).toContain('1 of 4 done');
    expect(button(host, 'Add a bank account, Done').disabled).toBe(true);
    act(() => Array.from(host.querySelectorAll('.gs-steps button')).find(b => b.textContent.startsWith('Add a card')).click());
    act(() => Array.from(host.querySelectorAll('.gs-steps button')).find(b => b.textContent.startsWith('Log a transaction')).click());
    act(() => Array.from(host.querySelectorAll('.gs-steps button')).find(b => b.textContent.startsWith('Explore features')).click());
    expect(onStep.mock.calls.map(c => c[0])).toEqual(['card', 'log', 'explore']);
    act(() => button(host, 'Hide checklist').click());
    expect(onHide).toHaveBeenCalledTimes(1);
    act(() => root.render(<GettingStarted steps={steps.map(s => ({ ...s, done: true }))} onStep={onStep} onHide={onHide} />));
    expect(host.querySelector('.getting-started')).toBeNull();
    done();
  });
});
