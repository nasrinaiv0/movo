// Existing remote AI regressions exercise paid access.
jest.mock('../lib/PlanContext', () => ({ usePlan: () => ({ can: () => true, requireFeature: () => true }) }));
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import NasrinAIChat from './NasrinAIChat';
import { supabase } from '../lib/supabaseClient';
import { CHAT_IDLE_MS } from '../lib/chatHistory';
import { hasQuestionReader, readQuestion } from '../lib/questionReader';
jest.mock('../lib/questionReader', () => ({ hasQuestionReader: jest.fn(() => false), readQuestion: jest.fn() }));
import { accountAIConsent, readAIConsent, setAIConsent } from '../lib/aiConsent';
jest.mock('../lib/aiConsent', () => ({
  ...jest.requireActual('../lib/aiConsent'),
  accountAIConsent: jest.fn(async (_session, accepted) => accepted),
}));

jest.mock('../lib/supabaseClient', () => ({
  supabase: { auth: { getSession: jest.fn() } }
}));
jest.mock('../lib/financeCacheCrypto', () => ({
  CHAT_CACHE_PREFIX: 'movo.chatHistory.v1:',
  encryptFinancialCache: async (_owner, _name, value) => JSON.stringify(value),
  decryptFinancialCache: async (_owner, _name, value) => value,
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

function setTextareaValue(textarea, value) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('NasrinAI consent and legal links', () => {
  let container;
  let root;
  let onOpenLegal;
  let originalFetch;

  beforeEach(async () => {
    originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ conversationId: null, messages: [] })
    });
    supabase.auth.getSession.mockResolvedValue({
      data: { session: { access_token: 'test-access-token' } },
      error: null
    });
    window.sessionStorage.clear();
    window.localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    onOpenLegal = jest.fn();
    await act(async () => {
      root.render(<NasrinAIChat
        session={{ user: { id: 'user-1' }, access_token: 'test-access-token' }}
        cloudMode
        onOpenLegal={onOpenLegal}
      />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    global.fetch.mockClear();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    global.fetch = originalFetch;
    window.sessionStorage.clear();
    jest.clearAllMocks();
  });

  const button = (label) => Array.from(container.querySelectorAll('button')).find(b => b.textContent.trim() === label || b.getAttribute('aria-label') === label);

  test('explains the exact consent boundary and keeps sending disabled until opt-in', () => {
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    const disclosure = container.querySelector('#movo-ai-context-disclosure');
    expect(dialog.getAttribute('aria-describedby')).toBe('movo-ai-context-disclosure');
    expect(disclosure.textContent).toContain('limited, account-scoped snapshot');
    expect(disclosure.textContent).toContain('recent transactions');
    expect(disclosure.textContent).toContain('separate from accepting the Terms of Service');
    expect(dialog.textContent).not.toContain('can never access');

    act(() => button('Not now').click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    setTextareaValue(container.querySelector('#movo-ai-prompt'), 'Summarize my spending');
    act(() => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(global.fetch).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull(); // trying to send asks for consent again

    act(() => {
      button('Privacy Policy').click();
      button('Terms').click();
    });
    expect(onOpenLegal).toHaveBeenNthCalledWith(1, 'PrivacyPolicy');
    expect(onOpenLegal).toHaveBeenNthCalledWith(2, 'TermsOfService');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('Enter adds a new line instead of sending; only the send button sends', async () => {
    await act(async () => button('I understand').click());
    const box = container.querySelector('#movo-ai-prompt');
    setTextareaValue(box, 'Summarize my spending');
    await act(async () => {
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(global.fetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
    expect(box.value).toBe('Summarize my spending');
  });

  test('retries a momentary NasrinAI failure once, then shows the reply', async () => {
    global.fetch
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'nasrinai_request_failed' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ conversationId: 'c1', reply: 'Recovered answer.' }) });
    await act(async () => button('I understand').click());
    setTextareaValue(container.querySelector('#movo-ai-prompt'), 'Should I invest my savings?');
    await act(async () => {
      container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 1500));
    });
    expect(container.textContent).toContain('Recovered answer.');
    expect(global.fetch.mock.calls.filter(([, o]) => o?.method === 'POST')).toHaveLength(2);
  });

  test('keeps Send disabled when consent is accepted but the draft is empty', async () => {
    await act(async () => button('I understand').click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Send message"]').disabled).toBe(true);
  });

  test('a consent saved after the request timed out is confirmed with the account instead of showing an error', async () => {
    accountAIConsent.mockRejectedValueOnce(new Error('aborted')).mockResolvedValueOnce(true);
    await act(async () => { button('I understand').click(); await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(accountAIConsent).toHaveBeenNthCalledWith(1, expect.objectContaining({ user: { id: 'user-1' } }), true);
    expect(accountAIConsent).toHaveBeenNthCalledWith(2, expect.objectContaining({ user: { id: 'user-1' } }));
    expect(container.textContent).not.toContain('Could not save. Please try again.');
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  test('a consent that the account did not save still shows the error', async () => {
    accountAIConsent.mockRejectedValueOnce(new Error('aborted')).mockResolvedValueOnce(false);
    await act(async () => { button('I understand').click(); await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(container.textContent).toContain('Could not save. Please try again.');
  });

  test('a failed consent read keeps chat locked and lets the user retry', async () => {
    accountAIConsent.mockRejectedValueOnce(new Error('aborted')).mockRejectedValueOnce(new Error('offline'));
    await act(async () => button('I understand').click());
    expect(accountAIConsent).toHaveBeenCalledTimes(2);
    expect(readAIConsent('user-1')).toBe(false);
    expect(container.textContent).toContain('Could not save. Please try again.');
    expect(button('I understand').disabled).toBe(false);
  });

  test('a late confirmation cannot restore consent after withdrawal', async () => {
    let confirm;
    accountAIConsent.mockRejectedValueOnce(new Error('aborted'))
      .mockImplementationOnce(() => new Promise(resolve => { confirm = resolve; }));
    await act(async () => button('I understand').click());
    expect(button('I understand').disabled).toBe(true);
    await act(async () => {
      setAIConsent('user-1', false);
      confirm(true);
    });
    expect(readAIConsent('user-1')).toBe(false);
    expect(button('I understand').disabled).toBe(false);
  });

  test('a late save failure never requests confirmation after switching accounts', async () => {
    let fail;
    accountAIConsent.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    await act(async () => button('I understand').click());
    await act(async () => {
      root.render(<NasrinAIChat session={{ user: { id: 'user-2' }, access_token: 'user-2-token' }} cloudMode />);
    });
    await act(async () => fail(new Error('aborted')));
    expect(accountAIConsent).toHaveBeenCalledTimes(1);
    expect(readAIConsent('user-1')).toBe(false);
    expect(readAIConsent('user-2')).toBe(false);
    expect(button('I understand').disabled).toBe(false);
  });

  test('sends the chat only after explicit consent and includes the consent flag and language', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ conversationId: 'conversation-1', reply: 'Here is your summary.' })
    });
    await act(async () => button('I understand').click());
    setTextareaValue(container.querySelector('#movo-ai-prompt'), 'Summarize my spending');
    expect(container.querySelector('button[aria-label="Send message"]').disabled).toBe(false);

    await act(async () => {
      container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const post = global.fetch.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(post).toBeTruthy();
    expect(accountAIConsent).toHaveBeenCalledWith(expect.objectContaining({ user: { id: 'user-1' } }), true);
    expect(JSON.parse(post[1].body)).toEqual({
      message: 'Summarize my spending',
      conversationId: null,
      consent: true,
      language: 'en',
      voiceMode: false
    });
    expect(container.textContent).toContain('Here is your summary.');
  });

  test('reduced motion scrolls instantly and a pending reply respects a reader who scrolled up', async () => {
    const prompt = container.querySelector('#movo-ai-prompt');
    const thread = container.querySelector('.movo-ai-thread');
    const tail = thread.lastElementChild;
    tail.scrollIntoView = jest.fn();
    await act(async () => button('I understand').click());
    let reply;
    global.fetch.mockReturnValueOnce(new Promise(resolve => { reply = resolve; }));
    setTextareaValue(prompt, 'Explain cash flow');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(tail.scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant', block: 'end' });
    tail.scrollIntoView.mockClear();
    thread.style.overflowY = 'auto';
    Object.defineProperties(thread, { scrollHeight: { value: 1000 }, clientHeight: { value: 300 } });
    thread.scrollTop = 100;
    thread.tabIndex = -1;
    act(() => thread.focus());
    act(() => thread.dispatchEvent(new Event('scroll')));
    await act(async () => reply({ ok: true, json: async () => ({ reply: 'Cash flow is money in and out.' }) }));
    expect(container.textContent).toContain('Cash flow is money in and out.');
    expect(tail.scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(thread);
  });

  test('does not run a rotating placeholder timer when animation is disabled', async () => {
    const interval = jest.spyOn(window, 'setInterval');
    try {
      await act(async () => root.render(<NasrinAIChat key="fresh" cloudMode={false} />));
      expect(interval.mock.calls.filter(([, ms]) => ms > 1000 && ms < 10000)).toEqual([]);
    } finally { interval.mockRestore(); }
  });

  test('composer placeholder starts with a helpful NasrinAI example', () => {
    const prompt = container.querySelector('#movo-ai-prompt');
    expect(prompt.getAttribute('placeholder')).toContain('Ask NasrinAI');
  });

  test('a suggested prompt leaves an unsent draft intact even when the request fails', async () => {
    await act(async () => button('I understand').click());
    const input = container.querySelector('#movo-ai-prompt');
    setTextareaValue(input, 'Keep this\nfor later');
    global.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'nasrinai_rate_limited' }) });
    await act(async () => button('Briefing').click());
    expect(container.querySelector('[role="alert"]').textContent).toContain('nasrinai_rate_limited');
    expect(input.value).toBe('Keep this\nfor later');
  });

  test('clicking Briefing automatically sends a useful prompt to chat', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ conversationId: 'briefing-conversation', reply: 'Your financial briefing.' })
    });
    await act(async () => button('I understand').click());

    await act(async () => {
      button('Briefing').click();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const post = global.fetch.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(post).toBeTruthy();
    expect(JSON.parse(post[1].body).message).toBe('Give me a financial briefing based on my recent MOVO income, spending, balances, and budgets.');
    expect(container.textContent).toContain('Your financial briefing.');
  });

  test('clicking Daily, Weekly, Monthly Trends automatically sends a trend prompt', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ conversationId: 'trends-conversation', reply: 'Your trends.' })
    });
    await act(async () => button('I understand').click());

    await act(async () => {
      button('Daily, Weekly, Monthly Trends').click();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const post = global.fetch.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(post).toBeTruthy();
    expect(JSON.parse(post[1].body).message).toBe('Analyze my actual MOVO transaction history and compare income, expenses, and net cash flow by day, week, and month. Use only available records, state the date ranges and totals clearly, and explain when there is insufficient historical data to identify a reliable trend. Do not estimate or invent transactions or figures.');
    expect(container.textContent).toContain('Your trends.');
  });

  test('does not append an old account response after switching users', async () => {
    let resolvePost;
    global.fetch.mockImplementation((url, options) => {
      if (options?.method === 'POST') {
        return new Promise(resolve => { resolvePost = resolve; });
      }
      return Promise.resolve({ ok: true, json: async () => ({ conversationId: null, messages: [] }) });
    });

    await act(async () => button('I understand').click());
    setTextareaValue(container.querySelector('#movo-ai-prompt'), 'Summarize my spending');
    await act(async () => {
      container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(resolvePost).toBeTruthy();

    await act(async () => {
      root.render(<NasrinAIChat
        session={{ user: { id: 'user-2' }, access_token: 'user-2-token' }}
        cloudMode
        onOpenLegal={onOpenLegal}
      />);
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    await act(async () => {
      resolvePost({ ok: true, json: async () => ({ conversationId: 'old-user-conversation', reply: 'STALE USER-1 FINANCIAL REPLY' }) });
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(container.textContent).not.toContain('STALE USER-1 FINANCIAL REPLY');
  });


  test('withdrawing consent prevents automatic retransmission after an in-flight chat failure', async () => {
    let complete;
    global.fetch.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    await act(async () => button('I understand').click());
    setTextareaValue(container.querySelector('#movo-ai-prompt'), 'Review my spending');
    await act(async () => {
      container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    await act(async () => {
      setAIConsent('user-1', false);
      complete({ ok: false, json: async () => ({ error: 'nasrinai_timeout' }) });
      await new Promise(resolve => setTimeout(resolve, 1300));
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('#movo-ai-prompt').value).toBe('Review my spending');
  });

  describe('voice conversation', () => {
    let contexts; let spoken; let saved; let recorders; let track;
    beforeEach(async () => {
      contexts = []; spoken = []; recorders = [];
      track = { stop: jest.fn(), addEventListener: jest.fn() };
      saved = { AudioContext: window.AudioContext, MediaRecorder: global.MediaRecorder, mediaDevices: navigator.mediaDevices, speechSynthesis: window.speechSynthesis, Utterance: global.SpeechSynthesisUtterance, Audio: window.Audio, raf: window.requestAnimationFrame };
      window.AudioContext = class {
        constructor() { this.state = 'suspended'; this.destination = {}; this.createdBeforeMic = !navigator.mediaDevices.getUserMedia.mock.calls.length; contexts.push(this); }
        resume() { this.state = 'running'; return Promise.resolve(); }
        close = jest.fn(() => Promise.resolve());
        createBuffer() { return {}; }
        createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
        createMediaStreamSource() { return { connect() {} }; }
        sampleValue = 128;
        createAnalyser() { return { fftSize: 1024, getByteTimeDomainData: (a) => a.fill(this.sampleValue) }; }
        decodeAudioData(_b, _ok, fail) { fail(new Error('unsupported')); return Promise.reject(new Error('unsupported')); }
      };
      global.MediaRecorder = class {
        static isTypeSupported() { return false; }
        constructor() { this.state = 'inactive'; this.mimeType = 'audio/mp4'; recorders.push(this); }
        start() { this.state = 'recording'; }
        stop() {
          this.state = 'inactive';
          this.ondataavailable?.({ data: new Blob(['x'.repeat(240)], { type: 'audio/mp4' }) });
          this.onstop?.();
        }
      };
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: jest.fn().mockResolvedValue({ getTracks: () => [track] }) } });
      window.speechSynthesis = { speak: jest.fn(u => spoken.push(u.text)), cancel: jest.fn() };
      global.SpeechSynthesisUtterance = function Utterance(text) { this.text = text; };
      window.Audio = function BlockedAudio() { this.play = () => Promise.reject(new Error('NotAllowedError')); this.pause = () => {}; };
      window.requestAnimationFrame = () => 0;
      global.URL.createObjectURL = jest.fn(() => 'blob:x'); global.URL.revokeObjectURL = jest.fn();
    });
    afterEach(() => {
      window.AudioContext = saved.AudioContext; global.MediaRecorder = saved.MediaRecorder; window.speechSynthesis = saved.speechSynthesis;
      global.SpeechSynthesisUtterance = saved.Utterance; window.Audio = saved.Audio; window.requestAnimationFrame = saved.raf;
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: saved.mediaDevices });
      jest.restoreAllMocks();
      jest.useRealTimers();
    });

    const settleVoice = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); }); };
    const startCapture = async () => {
      await act(async () => button('I understand')?.click());
      await act(async () => { button('Talk with NasrinAI').click(); });
    };

    test('manual dictation still records and submits a final clip when Web Audio cannot initialize', async () => {
      window.AudioContext = class { constructor() { throw new Error('Web Audio unavailable'); } };
      let now = 10000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'test dictation' }) });
      await startCapture();
      expect(recorders[0]?.state).toBe('recording');
      now += 1000;
      await act(async () => button('End voice conversation').click());
      await settleVoice();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(container.querySelector('#movo-ai-prompt').value).toBe('test dictation');
    });

    test('a short recording is transcribed when the user taps Stop before 600 ms', async () => {
      let now = 10000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'Yes' }) });
      await startCapture();
      now += 425;
      await act(async () => button('End voice conversation').click());
      await settleVoice();
      expect(container.querySelector('#movo-ai-prompt').value).toBe('Yes');
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    test.each(['', 'application/octet-stream'])('uses the encoded MP4 type when the recorder reports %j', async reportedType => {
      let now = 10000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      global.fetch.mockImplementationOnce(async (_url, options) => {
        const valid = JSON.parse(options.body).mime === 'audio/mp4';
        return { ok: valid, json: async () => valid ? { text: 'Lunch 250' } : { error: 'invalid_audio' } };
      });
      await startCapture();
      recorders[0].mimeType = reportedType;
      now += 1000;
      await act(async () => button('End voice conversation').click());
      await settleVoice();
      expect(container.querySelector('#movo-ai-prompt').value).toBe('Lunch 250');
    });

    test('withdrawing AI consent stops active voice and asks again before a new capture', async () => {
      await startCapture();
      await act(async () => setAIConsent('user-1', false));
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(button('Talk with NasrinAI')).toBeTruthy();
      act(() => button('Talk with NasrinAI').click());
      expect(container.textContent).toContain('Before you start');
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
      expect(global.fetch).not.toHaveBeenCalled();
    });
    const segment = async (advance) => {
      const callbacks = [];
      let now = 10000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      window.requestAnimationFrame = callback => { callbacks.push(callback); return callbacks.length; };
      await startCapture();
      contexts[contexts.length - 1].sampleValue = 140;
      await act(async () => callbacks.shift()());
      contexts[contexts.length - 1].sampleValue = 128;
      now += 1000;
      await act(async () => callbacks.shift()());
      if (advance) now += advance;
    };

    test('an active transcription failure stops capture, keeps the draft and permits a clean retry', async () => {
      setTextareaValue(container.querySelector('#movo-ai-prompt'), 'Keep my typed words');
      global.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'transcription_unavailable' }) });
      await segment();
      await settleVoice();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(contexts[0].close).toHaveBeenCalledTimes(1);
      expect(container.querySelector('.live')).toBeNull();
      expect(container.querySelector('#movo-ai-prompt').placeholder).not.toContain('Listening');
      expect(container.querySelector('#movo-ai-prompt').value).toBe('Keep my typed words');
      expect(global.fetch).toHaveBeenCalledTimes(1); // no final upload after failure
      await startCapture();
      expect(button('End voice conversation')).toBeTruthy();
      expect(contexts[1].close).not.toHaveBeenCalled();
      expect(container.querySelector('[role="alert"]')).toBeNull();
    });

    test('a stalled upload times out, aborts and releases the microphone', async () => {
      const schedule = global.setTimeout;
      let expire;
      jest.spyOn(global, 'setTimeout').mockImplementation((callback, delay, ...args) => {
        if (delay === 40000) expire = callback;
        return schedule(callback, delay, ...args);
      });
      global.fetch.mockImplementationOnce(() => new Promise(() => {}));
      await segment();
      await settleVoice();
      const signal = global.fetch.mock.calls[0][1].signal;
      await act(async () => expire());
      expect(signal.aborted).toBe(true);
      expect(container.querySelector('.live')).toBeNull();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(button('Talk with NasrinAI')).toBeTruthy();
    });

    test('a late permission result cannot replace the new recording or leak an old microphone stream', async () => {
      let allowOld;
      const oldTrack = { stop: jest.fn() };
      navigator.mediaDevices.getUserMedia.mockImplementationOnce(() => new Promise(resolve => { allowOld = resolve; }));
      await startCapture();
      act(() => button('End voice conversation').click());
      await startCapture();
      await act(async () => allowOld({ getTracks: () => [oldTrack] }));
      expect(oldTrack.stop).toHaveBeenCalledTimes(1);
      expect(track.stop).not.toHaveBeenCalled();
      expect(recorders).toHaveLength(1);
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: '' }) });
      await act(async () => button('End voice conversation').click());
      await settleVoice();
      expect(track.stop).toHaveBeenCalledTimes(1);
    });

    test('old transcription results never enter a restarted voice session', async () => {
      let finishOld;
      global.fetch.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
      await segment();
      await settleVoice();
      act(() => button('End voice conversation').click());
      await startCapture();
      await act(async () => finishOld({ ok: true, json: async () => ({ text: 'Obsolete words' }) }));
      expect(container.querySelector('#movo-ai-prompt').value).toBe('');
      expect(button('End voice conversation')).toBeTruthy();
    });

    test.each(['recorder', 'track', 'pagehide'])('%s interruption stops capture without uploading unfinished audio', async (kind) => {
      await startCapture();
      act(() => {
        if (kind === 'recorder') recorders[0].onerror();
        if (kind === 'track') track.addEventListener.mock.calls[0][1]();
        if (kind === 'pagehide') window.dispatchEvent(new Event('pagehide'));
      });
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(button('Talk with NasrinAI')).toBeTruthy();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test('backgrounding aborts an upload and ignores its late result', async () => {
      let finish;
      global.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      await segment();
      await settleVoice();
      const signal = global.fetch.mock.calls[0][1].signal;
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      await act(async () => finish({ ok: true, json: async () => ({ text: 'Late words' }) }));
      expect(signal.aborted).toBe(true);
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(container.querySelector('#movo-ai-prompt').value).toBe('');
      expect(button('Talk with NasrinAI')).toBeTruthy();
    });

    test('a recorder start failure releases capture instead of leaving Listening active', async () => {
      jest.spyOn(MediaRecorder.prototype, 'start').mockImplementation(() => { throw new Error('capture interrupted'); });
      await startCapture();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(button('Talk with NasrinAI')).toBeTruthy();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test('leaving chat aborts transcription and releases the microphone', async () => {
      global.fetch.mockImplementationOnce(() => new Promise(() => {}));
      await segment();
      await settleVoice();
      const signal = global.fetch.mock.calls[0][1].signal;
      await act(async () => root.render(<p>Home</p>));
      expect(signal.aborted).toBe(true);
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(contexts[0].close).toHaveBeenCalledTimes(1);
    });

    test('shows recognized speech in the composer without auto-sending it', async () => {
      const callbacks = [];
      const originalNow = Date.now;
      let now = 10000;
      Date.now = () => now;
      window.requestAnimationFrame = (callback) => { callbacks.push(callback); return callbacks.length; };
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'I spent on groceries' }) });
      try {
        await act(async () => button('I understand').click());
        await act(async () => {
          button('Talk with NasrinAI').click();
          await new Promise(resolve => setTimeout(resolve, 0));
        });
        expect(callbacks.length).toBeGreaterThan(0);
        contexts[0].sampleValue = 140;
        await act(async () => { callbacks.shift()(); });
        contexts[0].sampleValue = 128;
        now = 11000;
        await act(async () => {
          callbacks.shift()();
          await new Promise(resolve => setTimeout(resolve, 20));
        });
        expect(container.querySelector('#movo-ai-prompt').value).toContain('I spent on groceries');
        expect(global.fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
        expect(JSON.parse(global.fetch.mock.calls[0][1].body).action).toBe('transcribe');
      } finally {
        Date.now = originalNow;
      }
    });

    test('when the iPhone level meter only reads silence, voice switches to tap-to-finish and still transcribes', async () => {
      const callbacks = [];
      const originalNow = Date.now;
      let now = 10000;
      Date.now = () => now;
      window.requestAnimationFrame = (callback) => { callbacks.push(callback); return callbacks.length; };
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'Lunch 250 at Mang Inasal' }) });
      try {
        await act(async () => button('I understand').click());
        await act(async () => {
          button('Talk with NasrinAI').click();
          await new Promise(resolve => setTimeout(resolve, 0));
        });
        // ~1.6 s of a perfectly flat signal: the meter is not receiving the microphone.
        for (let i = 0; i < 96; i += 1) { now += 16; await act(async () => { callbacks.shift()(); }); }
        expect(container.querySelector('#movo-ai-prompt').getAttribute('placeholder')).toBe('Listening — tap the mic when you’re done');
        // Past the usual 8 s silence cut-off, the clip keeps recording instead of being thrown away.
        now += 9000;
        await act(async () => { callbacks.shift()(); });
        expect(global.fetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(0);
        // Tapping the mic finishes and sends the clip for transcription.
        await act(async () => {
          button('End voice conversation').click();
          await new Promise(resolve => setTimeout(resolve, 20));
        });
        expect(JSON.parse(global.fetch.mock.calls.find(([, options]) => options?.method === 'POST')[1].body).action).toBe('transcribe');
        expect(container.querySelector('#movo-ai-prompt').value).toContain('Lunch 250 at Mang Inasal');
      } finally {
        Date.now = originalNow;
      }
    });

    test('transcribes the final iOS-style recording after Stop even when quiet speech was not detected', async () => {
      const originalNow = Date.now;
      let now = 10000;
      Date.now = () => now;
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'Buy groceries tomorrow' }) });
      try {
        await act(async () => button('I understand').click());
        await act(async () => {
          button('Talk with NasrinAI').click();
          await new Promise(resolve => setTimeout(resolve, 0));
        });
        expect(button('End voice conversation')).toBeTruthy();
        now = 11000;
        await act(async () => {
          button('End voice conversation').click();
          await new Promise(resolve => setTimeout(resolve, 30));
        });
        expect(container.querySelector('#movo-ai-prompt').value).toContain('Buy groceries tomorrow');
        expect(button('Talk with NasrinAI')).toBeTruthy();
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(JSON.parse(global.fetch.mock.calls[0][1].body).action).toBe('transcribe');
        expect(JSON.parse(global.fetch.mock.calls[0][1].body).mime).toBe('audio/mp4');
      } finally {
        Date.now = originalNow;
      }
    });

    test('keeps capture alive until an asynchronous final recorder event and transcribes the complete clip', async () => {
      let finishRecording;
      let now = 10000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      jest.spyOn(MediaRecorder.prototype, 'stop').mockImplementation(function () {
        this.state = 'inactive';
        finishRecording = () => {
          // Safari must still have the capture session when it flushes encoded bytes.
          expect(track.stop).not.toHaveBeenCalled();
          expect(contexts[0].close).not.toHaveBeenCalled();
          this.ondataavailable?.({ data: new Blob(['final clip '.repeat(30)], { type: 'audio/mp4' }) });
          this.onstop?.();
        };
      });
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'Complete final words' }) });
      await startCapture();
      now += 1000;
      act(() => button('End voice conversation').click());
      expect(track.stop).not.toHaveBeenCalled();
      await act(async () => finishRecording());
      await settleVoice();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(contexts[0].close).toHaveBeenCalledTimes(1);
      expect(container.querySelector('#movo-ai-prompt').value).toBe('Complete final words');
    });

    test.each(['consent withdrawal', 'unmount'])('releases a pending final recording immediately on %s and ignores late encoded data', async kind => {
      let finishRecording;
      let now = 10000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      jest.spyOn(MediaRecorder.prototype, 'stop').mockImplementation(function () {
        this.state = 'inactive';
        finishRecording = () => {
          this.ondataavailable?.({ data: new Blob(['late clip '.repeat(30)], { type: 'audio/mp4' }) });
          this.onstop?.();
        };
      });
      await startCapture();
      now += 1000;
      act(() => button('End voice conversation').click());
      expect(track.stop).not.toHaveBeenCalled();
      expect(contexts[0].close).not.toHaveBeenCalled();
      await act(async () => {
        if (kind === 'unmount') root.render(<p>Home</p>);
        else setAIConsent('user-1', false);
      });
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(contexts[0].close).toHaveBeenCalledTimes(1);
      await act(async () => finishRecording());
      expect(global.fetch).not.toHaveBeenCalled();
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(contexts[0].close).toHaveBeenCalledTimes(1);
      if (kind !== 'unmount') expect(container.querySelector('#movo-ai-prompt').value).toBe('');
    });

    test('releases capture after 1500 ms when the encoder never emits its final stop event', async () => {
      let now = 10000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      jest.spyOn(MediaRecorder.prototype, 'stop').mockImplementation(function () { this.state = 'inactive'; });
      await startCapture();
      jest.useFakeTimers();
      try {
        now += 1000;
        act(() => button('End voice conversation').click());
        act(() => jest.advanceTimersByTime(1499));
        expect(track.stop).not.toHaveBeenCalled();
        expect(contexts[0].close).not.toHaveBeenCalled();
        act(() => jest.advanceTimersByTime(1));
        expect(track.stop).toHaveBeenCalledTimes(1);
        expect(contexts[0].close).toHaveBeenCalledTimes(1);
        expect(global.fetch).not.toHaveBeenCalled();
      } finally { jest.useRealTimers(); }
    });

    test('works when the recorder exposes no optional MIME capability probe', async () => {
      MediaRecorder.isTypeSupported = undefined;
      await startCapture();
      expect(button('End voice conversation')).toBeTruthy();
      expect(recorders[0].state).toBe('recording');
      expect(track.stop).not.toHaveBeenCalled();
    });

    test('shows a transcription error if the final recording cannot be transcribed', async () => {
      const originalNow = Date.now;
      let now = 10000;
      Date.now = () => now;
      global.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'transcription_unavailable' }) });
      try {
        await act(async () => button('I understand').click());
        await act(async () => {
          button('Talk with NasrinAI').click();
          await new Promise(resolve => setTimeout(resolve, 0));
        });
        now = 11000;
        await act(async () => {
          button('End voice conversation').click();
          await new Promise(resolve => setTimeout(resolve, 30));
        });
        expect(container.textContent).toContain('Voice transcription is temporarily unavailable');
        expect(container.querySelector('#movo-ai-prompt').value).toBe('');
      } finally {
        Date.now = originalNow;
      }
    });

    test('detects quieter microphone input and transcribes after a short pause', async () => {
      const callbacks = [];
      const originalNow = Date.now;
      let now = 10000;
      Date.now = () => now;
      window.requestAnimationFrame = callback => { callbacks.push(callback); return callbacks.length; };
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'Quiet voice was heard' }) });
      try {
        await act(async () => button('I understand').click());
        await act(async () => {
          button('Talk with NasrinAI').click();
          await new Promise(resolve => setTimeout(resolve, 0));
        });
        contexts[0].sampleValue = 130; // RMS 0.015625: below the old 0.025 cutoff
        await act(async () => { callbacks.shift()(); });
        contexts[0].sampleValue = 128;
        now = 11000;
        await act(async () => {
          callbacks.shift()();
          await new Promise(resolve => setTimeout(resolve, 25));
        });
        expect(container.querySelector('#movo-ai-prompt').value).toContain('Quiet voice was heard');
      } finally {
        Date.now = originalNow;
      }
    });

    test('unlocks audio inside the mic tap and falls back to the device voice when playback is blocked', async () => {
      await act(async () => button('I understand').click());
      await act(async () => { button('Talk with NasrinAI').click(); await new Promise(r => setTimeout(r, 0)); });
      expect(contexts).toHaveLength(1);
      expect(contexts[0].createdBeforeMic).toBe(true); // created in the tap, before any await (iOS autoplay)
      expect(contexts[0].state).toBe('running');

      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ conversationId: 'c1', reply: 'You spent **500** on food.', audioParts: [{ mime: 'audio/mpeg', data: btoa('mp3') }] }) });
      setTextareaValue(container.querySelector('#movo-ai-prompt'), 'How much on food?');
      await act(async () => {
        container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await new Promise(r => setTimeout(r, 20));
      });
      const post = global.fetch.mock.calls.find(([, o]) => o?.method === 'POST');
      expect(JSON.parse(post[1].body).voiceMode).toBe(true);
      expect(spoken).toContain('You spent 500 on food.');
    });
  });
});
describe('charts from on-device records', () => {
  test('a chart request is drawn at once while offline and signed out, and never sent to NasrinAI', async () => {
    const { buildChatChart, chartSummary } = jest.requireActual('../lib/chatCharts');
    const now = new Date();
    const txs = [{ amount: 300, type: 'expense', category: 'Food & drinks', date: now.toISOString() },
      { amount: 100, type: 'expense', category: 'Transport', date: now.toISOString() }];
    const onLocalChart = jest.fn((text) => { const chart = buildChatChart(text, { txs, now }); return chart ? { chart, text: chartSummary(chart) } : null; });
    const originalFetch = global.fetch;
    global.fetch = jest.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => { root.render(<NasrinAIChat session={null} cloudMode={false} onLocalChart={onLocalChart} />); });
    const box = container.querySelector('#movo-ai-prompt');
    setTextareaValue(box, 'Show my spending chart');
    await act(async () => { container.querySelector('button[aria-label="Send message"], .movo-ai-send')?.click(); await new Promise(resolve => setTimeout(resolve, 0)); });
    const figure = container.querySelector('figure.cc-categories');
    expect(figure).not.toBeNull();
    expect(figure.textContent).toContain('Spending by category');
    expect(figure.textContent).toContain('75%');
    expect(container.textContent).toContain('Food & Dining is the largest at 75%');
    expect(global.fetch).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
    global.fetch = originalFetch;
  });
});

describe('chat inactivity and history', () => {
  let container;
  let root;
  let originalFetch;
  const paidSession = { user: { id: 'chat-owner' }, access_token: 'chat-owner-token' };
  const reply = (payload) => ({ ok: true, json: async () => payload });
  const button = (label) => Array.from(document.querySelectorAll('button')).find((item) =>
    item.getAttribute('aria-label') === label || item.textContent.includes(label));
  const render = async (props = {}) => act(async () => root.render(<NasrinAIChat {...props} />));
  const tick = (delay) => act(() => jest.advanceTimersByTime(delay));
  const submit = async (text) => {
    setTextareaValue(container.querySelector('#movo-ai-prompt'), text);
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  };
  const choose = async (label) => act(async () => button(label).click());

  beforeEach(() => {
    jest.useFakeTimers('modern');
    jest.setSystemTime(new Date('2026-11-18T08:00:00Z'));
    localStorage.clear();
    sessionStorage.clear();
    originalFetch = global.fetch;
    global.fetch = jest.fn();
    supabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  describe('the model on the iPhone', () => {
    const online = jest.spyOn(window.navigator, 'onLine', 'get');
    const choice = { topic: 'spending', period: 'thisWeek', category: 'food' };
    const onChoiceAnswer = jest.fn();
    let settle;
    beforeEach(() => {
      online.mockReturnValue(true);
      onChoiceAnswer.mockReset().mockReturnValue('**Spending: ₱2,545.00**');
      hasQuestionReader.mockReturnValue(true);
      readQuestion.mockReset().mockImplementation(() => ({ cancel: jest.fn(), answer: new Promise(resolve => { settle = resolve; }) }));
    });
    afterEach(() => hasQuestionReader.mockReturnValue(false));
    afterAll(() => online.mockRestore());

    test('sorts a question only while NasrinAI cannot be reached, and MOVO adds the figures', async () => {
      await render({ onChoiceAnswer, onLocalAnswer: () => null });
      await submit('Did I go overboard on meals lately?');
      expect(readQuestion).toHaveBeenCalledWith('Did I go overboard on meals lately?', expect.any(String));
      expect(container.querySelector('.movo-ai-thinking')).toBeTruthy();
      await act(async () => settle(choice));
      expect(onChoiceAnswer).toHaveBeenCalledWith(choice);
      expect(container.querySelector('.movo-ai-thinking')).toBeNull();
      expect(container.textContent).toContain('₱2,545.00');
      expect(container.textContent).toContain('On this device');
      expect(container.querySelector('#movo-ai-prompt').value).toBe('');
      expect(global.fetch).not.toHaveBeenCalled();
    });

    test('keeps the usual reply when nothing was understood', async () => {
      await render({ onChoiceAnswer });
      await submit('Tell me something nice');
      await act(async () => settle(null));
      expect(onChoiceAnswer).not.toHaveBeenCalled();
      expect(container.textContent).toContain('Sign in to ask me questions about your money.');
      expect(container.textContent.match(/Tell me something nice/g)).toHaveLength(1);
    });

    test('is not used when NasrinAI can answer, or when the word lists already did', async () => {
      global.fetch.mockResolvedValue(reply({ messages: [], conversations: [], nextOffset: null }));
      await render({ onChoiceAnswer, session: paidSession, cloudMode: true });
      await submit('Did I go overboard on meals lately?');
      await render({ onChoiceAnswer, onLocalAnswer: () => 'Known' });
      await submit('How much did I spend?');
      expect(container.textContent).toContain('Known');
      expect(readQuestion).not.toHaveBeenCalled();
    });

    test('drops a late answer after the chat was closed', async () => {
      await render({ onChoiceAnswer });
      await submit('Did I go overboard on meals lately?');
      const { cancel } = readQuestion.mock.results[0].value;
      await act(async () => root.render(null));
      expect(cancel).toHaveBeenCalled();
      await act(async () => settle(choice));
      expect(onChoiceAnswer).not.toHaveBeenCalled();
    });
  });

  test('typing extends the deadline and a fresh chat preserves the draft and saved local transcript', async () => {
    await render({ onLocalAnswer: () => 'Saved device answer' });
    await submit('How much did I spend?');
    tick(CHAT_IDLE_MS - 1);
    expect(container.textContent).toContain('Saved device answer');
    setTextareaValue(container.querySelector('#movo-ai-prompt'), 'Draft for later');
    tick(CHAT_IDLE_MS - 1);
    expect(container.textContent).toContain('Saved device answer');
    tick(1);
    expect(container.textContent).not.toContain('Saved device answer');
    expect(container.querySelector('#movo-ai-prompt').value).toBe('Draft for later');
    await choose('Chat history');
    await choose('How much did I spend?');
    expect(container.textContent).toContain('Saved device answer');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('opens a blank chat after time away while retaining the previous conversation across remounts', async () => {
    await render({ onLocalAnswer: () => 'Previous device answer' });
    await submit('Previous device question');
    await act(async () => root.render(null));
    tick(CHAT_IDLE_MS);
    await render();
    expect(container.textContent).not.toContain('Previous device answer');
    await choose('Chat history');
    await choose('Previous device question');
    expect(container.textContent).toContain('Previous device answer');
    await render({ session: paidSession, cloudMode: false });
    await choose('Chat history');
    expect(document.querySelector('[role="dialog"]').textContent).toContain('No saved chats yet.');
  });

  test('checks elapsed time on resume if the mobile timer was suspended', async () => {
    await render({ onLocalAnswer: () => 'Reply before suspension' });
    await submit('Question before suspension');
    jest.setSystemTime(Date.now() + CHAT_IDLE_MS);
    act(() => window.dispatchEvent(new Event('pageshow')));
    expect(container.textContent).not.toContain('Reply before suspension');
    await choose('Chat history');
    await choose('Question before suspension');
    expect(container.textContent).toContain('Reply before suspension');
  });

  // jsdom has no layout. Supply a scrolling conversation like MOVO's split-pane
  // layout and let the real component process each send, reply and scroll.
  async function readingSession() {
    let resolve;
    global.fetch.mockImplementation(() => new Promise(done => { resolve = done; }));
    setAIConsent(paidSession.user.id, true);
    await render({ session: paidSession, cloudMode: true, onLocalAnswer: q => q === 'Local' ? 'Local reply' : null });
    const log = container.querySelector('[role="log"]');
    log.style.overflowY = 'auto';
    Object.defineProperties(log, {
      clientHeight: { value: 300 },
      scrollHeight: { get: () => 1200 + log.querySelectorAll('article').length * 200 },
    });
    const bottom = () => log.scrollHeight - log.clientHeight;
    const scroll = distance => act(() => {
      log.scrollTop = bottom() - distance;
      log.dispatchEvent(new Event('scroll'));
    });
    const answer = async () => act(async () => resolve(reply({ conversationId: 'cloud', reply: 'Delayed reply' })));
    await submit('Local');
    await submit('Remote');
    return { log, scroll, bottom, answer };
  }

  test('a delayed answer and busy updates preserve reading position and keyboard focus', async () => {
    const { log, scroll, bottom, answer } = await readingSession();
    scroll(300);
    const before = log.scrollTop;
    const site = container.querySelector('.movo-ai-open-site');
    site.focus();
    tick(7100);
    expect(log.scrollTop).toBe(before);
    await answer();
    expect(container.textContent).toContain('Delayed reply');
    expect(log.scrollTop).toBe(before);
    expect(document.activeElement).toBe(site);
    expect(button('Jump to latest')).toBeTruthy();
    await choose('Jump to latest');
    expect(log.scrollTop).toBe(bottom());
    expect(button('Jump to latest')).toBeUndefined();
  });

  test('an explicit send follows from history but a subsequent scroll can stop following', async () => {
    const { log, scroll, bottom, answer } = await readingSession();
    scroll(81);
    const before = log.scrollTop;
    await answer();
    expect(log.scrollTop).toBe(before);
    expect(button('Jump to latest')).toBeTruthy();
    await submit('Local');
    expect(log.scrollTop).toBe(bottom());
    expect(button('Jump to latest')).toBeUndefined();
  });

  test('a reply follows when the reader was already near the end before a large update', async () => {
    const { log, scroll, bottom, answer } = await readingSession();
    scroll(80);
    await answer();
    expect(log.scrollTop).toBe(bottom());
    expect(button('Jump to latest')).toBeUndefined();
  });

  test('keeps an in-flight cloud reply in its original chat, starts a new server thread after idle and reopens history', async () => {
    let complete;
    global.fetch.mockImplementation((url, options) => {
      if (options.method === 'POST') {
        if (!complete) return new Promise((resolve) => { complete = resolve; });
        return Promise.resolve(reply({ conversationId: 'cloud-2', reply: 'New cloud reply' }));
      }
      if (url.includes('history=1')) return Promise.resolve(reply({
        conversations: [{ id: 'cloud-1', title: 'Previous cloud question', updatedAt: '2026-11-18T08:10:00Z' }],
      }));
      return Promise.resolve(reply({ conversationId: 'cloud-1', messages: [{ id: 'saved-a', role: 'assistant', content: 'Saved cloud reply' }] }));
    });
    localStorage.setItem('movo.ai.ack.v1.chat-owner', '1');
    await render({ session: paidSession, cloudMode: true });
    await submit('Previous cloud question');
    tick(CHAT_IDLE_MS);
    expect(container.textContent).toContain('Previous cloud question');
    await act(async () => { complete(reply({ conversationId: 'cloud-1', reply: 'Saved cloud reply' })); });
    expect(container.textContent).toContain('Saved cloud reply');
    tick(CHAT_IDLE_MS);
    expect(container.textContent).not.toContain('Saved cloud reply');
    await submit('New cloud question');
    const sent = global.fetch.mock.calls.filter(([, options]) => options.method === 'POST');
    expect(JSON.parse(sent[1][1].body).conversationId).toBeNull();
    await choose('Chat history');
    await choose('Previous cloud question');
    expect(container.textContent).toContain('Saved cloud reply');
    expect(container.textContent).not.toContain('New cloud reply');
  });
});
