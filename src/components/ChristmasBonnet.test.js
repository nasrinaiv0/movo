import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ChristmasBonnetContext } from './ChristmasBonnet';
import { PlushPortrait, resolveHomeMascot } from './PlushMascots';
import AriesMascot from './AriesMascot';
import { ZodiacSignInRow } from './ZodiacMascots';
import { ZODIAC } from '../lib/homeHero';
global.IS_REACT_ACT_ENVIRONMENT = true;

test('switch decorates every plush expression and sign-in mascot without changing source images', () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const render = enabled => act(() => root.render(<ChristmasBonnetContext.Provider value={enabled}>
    {ZODIAC.flatMap(({ id }) => ['calm', 'happy', 'concerned'].map(expression =>
      <PlushPortrait key={id + expression} mascot={resolveHomeMascot('plush:' + id, true).plush} expression={expression} lookAt />))}
    <AriesMascot animated={false} /><ZodiacSignInRow />
  </ChristmasBonnetContext.Provider>));
  try {
    render(false);
    const urls = [...host.querySelectorAll('img')].map(img => img.getAttribute('src'));
    expect(urls).toHaveLength(36);
    expect(host.querySelectorAll('[data-christmas-bonnet]')).toHaveLength(0);
    render(true);
    expect([...host.querySelectorAll('img')].map(img => img.getAttribute('src'))).toEqual(urls);
    expect(host.querySelectorAll('.plush-look-at [data-christmas-bonnet]')).toHaveLength(42);
    expect(host.querySelectorAll('.auth-zodiac-row [data-christmas-bonnet]')).toHaveLength(14);
    render(false);
    expect(host.querySelectorAll('[data-christmas-bonnet]')).toHaveLength(0);
  } finally { act(() => root.unmount()); }
});
