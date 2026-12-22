import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Walkthrough from './Walkthrough';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('the welcome montage has a still fallback and no player or controls with motion disabled', () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    act(() => root.render(<Walkthrough onGuide={jest.fn()} onDone={jest.fn()} />));
    const art = host.querySelector('.intro-art');
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.querySelector('button, [role=button], [tabindex], a')).toBeNull();
    expect(art.querySelector('.intro-reel img')?.getAttribute('src')).toMatch(/movo-welcome-v1\.webp$/);
    expect(art.querySelector('video, .intro-scroll-row')).toBeNull();
    expect(art.querySelector('.aries-mascot')).not.toBeNull();
    expect(art.querySelector('.jade-cards')).not.toBeNull();
  } finally {
    act(() => root.unmount());
  }
});

test('the welcome page offers the video without completing setup or creating sample records', () => {
  const app = document.createElement('div'); document.body.appendChild(app);
  const root = createRoot(app); const onDone = jest.fn(); const onGuide = jest.fn();
  act(() => root.render(<Walkthrough onGuide={onGuide} onDone={onDone} />));
  expect(app.textContent).toContain('Welcome to MOVO');
  expect(document.activeElement).toBe(app.querySelector('.movo-intro'));
  const choices = app.querySelector('section.intro-options');
  expect(document.getElementById(choices.getAttribute('aria-labelledby')).textContent).toBe('Get started');
  expect(app.querySelector('.getting-started, [role=progressbar]')).toBeNull();
  act(() => app.querySelector('.intro-play').click());
  expect(onGuide).toHaveBeenCalledTimes(1);
  expect(onDone).not.toHaveBeenCalled();
  act(() => app.querySelector('.intro-skip').click());
  expect(onDone).toHaveBeenCalledTimes(1);
  act(() => root.unmount()); app.remove();
});

test('Welcome keeps focus on the guide button when Back restores it before the welcome effect', () => {
  const app = document.createElement('div');
  document.body.appendChild(app);
  const root = createRoot(app);
  function ReturningFromGuide() {
    // On browser Back, the guide can restore focus before passive effects run.
    React.useLayoutEffect(() => { app.querySelector('.intro-play').focus(); }, []);
    return <Walkthrough onGuide={jest.fn()} onDone={jest.fn()} />;
  }
  try {
    act(() => root.render(<ReturningFromGuide />));
    expect(document.activeElement).toBe(app.querySelector('.intro-play'));
  } finally {
    act(() => root.unmount());
    app.remove();
  }
});

test('welcome offers sign in, sign up and local with a file import', async () => {
  const app = document.createElement('div'); document.body.appendChild(app);
  const root = createRoot(app); const onAccount = jest.fn(); const onImport = jest.fn(async () => ({ ok: true, message: 'Added 2 accounts.' }));
  act(() => root.render(<Walkthrough onDone={() => {}} onAccount={onAccount} onImport={onImport} />));
  const click = (label) => act(() => Array.from(app.querySelectorAll('button')).find(b => b.textContent.startsWith(label)).click());
  click('Sign in'); expect(onAccount).toHaveBeenLastCalledWith('signin');
  click('Sign up'); expect(onAccount).toHaveBeenLastCalledWith('signup');
  click('Continue with this device only');
  expect(app.textContent).toContain('Bring your money data');
  const input = app.querySelector('input[type="file"]');
  const file = {name:'backup.json',size:200,type:'application/json',text:async()=>JSON.stringify({accounts:[{name:'Savings',balance:100}]})};
  Object.defineProperty(input, 'files', {value:[file],configurable:true});
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(app.querySelector('[aria-label="Uploaded file preview"]')).not.toBeNull();
  expect(app.textContent).toContain('1 accounts');
  expect(onImport).not.toHaveBeenCalled();
  click('Save records');
  expect(app.textContent).toContain('Save the selected supported records to this device only?');
  expect(onImport).not.toHaveBeenCalled();
  click('Keep preview');
  expect(onImport).not.toHaveBeenCalled();
  click('Save records');
  await act(async()=>{click('Confirm save locally');});
  expect(onImport).toHaveBeenCalledWith(file);
  expect(app.querySelector('[role="status"]').textContent).toBe('Added 2 accounts.');
  act(() => root.unmount()); app.remove();
});

test('onboarding discard requires confirmation and cannot call save handler',async()=>{
 const node=document.createElement('div');document.body.append(node);
 const root=createRoot(node),onImport=jest.fn(async()=>({ok:true,message:'saved'}));
 act(()=>root.render(<Walkthrough onImport={onImport} onDone={()=>{}} />));
 const click=async text=>{const el=[...node.querySelectorAll('button')].find(x=>x.textContent.startsWith(text));expect(el).toBeTruthy();await act(async()=>el.click());};
 await click('Continue with this device only');
 const input=node.querySelector('input[type=file]');
 const file={name:'bank.json',size:100,text:async()=>JSON.stringify({accounts:[{name:'Safe bank',balance:55}]})};
 Object.defineProperty(input,'files',{value:[file],configurable:true});
 await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})));
 await click('Discard records');
 expect(onImport).not.toHaveBeenCalled();
 await click('Confirm discard');
 expect(node.textContent).toContain('No existing MOVO records changed');
 expect(onImport).not.toHaveBeenCalled();
 act(()=>root.unmount());node.remove();
});

test('continuing on this device finishes the welcome when no import is offered', () => {
  const app = document.createElement('div'); document.body.appendChild(app);
  const root = createRoot(app); const onDone = jest.fn();
  act(() => root.render(<Walkthrough onDone={onDone} />));
  act(() => Array.from(app.querySelectorAll('button')).find(b => b.textContent.startsWith('Continue with this device only')).click());
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(app.querySelector('.tour-spot')).toBeNull();
  act(() => root.unmount()); app.remove();
});
