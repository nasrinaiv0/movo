import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ChristmasBonnetContext } from './ChristmasBonnet';
import { PlushPortrait, resolveHomeMascot } from './PlushMascots';
import AriesMascot from './AriesMascot';
import { ZodiacSignInRow } from './ZodiacMascots';
import { ZODIAC } from '../lib/homeHero';
global.IS_REACT_ACT_ENVIRONMENT = true;

test('only classic Aries wears a Christmas hat and other holidays preserve their outfits', () => {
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
    for (const enabled of [true, 'christmas']) {
      render(enabled);
      expect(host.querySelectorAll('.plush-look-at .festive-portrait')).toHaveLength(0);
      expect(host.querySelectorAll('[data-christmas-bonnet]')).toHaveLength(2);
      expect(host.querySelectorAll('.auth-zodiac-row [data-zodiac="aries"] [data-christmas-bonnet]')).toHaveLength(1);
    }
    for (const id of ['new_year', 'lunar_new_year', 'valentines', 'eid', 'halloween', 'diwali']) {
      render(id);
      expect(host.querySelectorAll('[data-christmas-bonnet]')).toHaveLength(0);
      expect(host.querySelectorAll('[data-mascot-costume="' + id + '"]')).toHaveLength(57);
      expect([...host.querySelectorAll('img')].map(img => img.getAttribute('src'))).toEqual(urls);
    }
    render(false);
    expect(host.querySelector('[data-mascot-costume]')).toBeNull();
    expect(host.querySelectorAll('[data-christmas-bonnet]')).toHaveLength(0);
  } finally { act(() => root.unmount()); }
});
