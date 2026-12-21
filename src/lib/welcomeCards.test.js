import { WELCOME_CARDS, WELCOME_LOOP_MS, welcomeCardPose } from './welcomeCards';

test('the three decorative prints are distinct, self-contained MOVO illustrations', () => {
  expect(WELCOME_CARDS.map(({ name }) => name)).toEqual(['Gold', 'Platinum', 'Silver']);
  for (const { name, src } of WELCOME_CARDS) {
    expect(src).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    const xml = decodeURIComponent(src.slice(src.indexOf(',') + 1));
    const svg = new DOMParser().parseFromString(xml, 'image/svg+xml');
    expect(svg.querySelector('parsererror, image, script, foreignObject')).toBeNull();
    expect(svg.documentElement.getAttribute('viewBox')).toBe('0 0 160 102');
    expect(svg.documentElement.textContent).toContain(name.toUpperCase());
    expect(svg.querySelector('pattern')).not.toBeNull();
    expect(xml).not.toMatch(/href=|supabase|storage:|token=/i);
  }
});

test('each card has a long readable hold and the print changes only at the edge', () => {
  expect(WELCOME_LOOP_MS).toBe(9400);
  const step = WELCOME_LOOP_MS / 3;
  for (let i = 0; i < 3; i++) {
    for (const ms of [0, 700, 1450, 2200]) {
      expect(welcomeCardPose(i * step + ms)).toMatchObject({ index: i, turn: 0 });
    }
    const edge = (i + .86) * step;
    const before = welcomeCardPose(edge - .01);
    const after = welcomeCardPose(edge + .01);
    expect(before.index).toBe(i);
    expect(after.index).toBe((i + 1) % 3);
    expect(before.turn).toBeCloseTo(Math.PI / 2, 3);
    expect(after.turn).toBeCloseTo(-Math.PI / 2, 3);
  }
  expect(welcomeCardPose(WELCOME_LOOP_MS)).toEqual(welcomeCardPose(0));
});
