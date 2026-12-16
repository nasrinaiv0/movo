import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import BriefingActions, { useBriefingActions } from './BriefingActions';

const inputs = {owner:'A',generation:1,today:'2026-12-16',permitted:true,visible:true,open:true,
  renewals:[{next:'2026-12-17',name:'Never render me'}], limits:[{spent:82,monthly_limit:100,level:'warn'}],plans:[{target:10,saved:10}]};
function Harness({onReview, ...props}) {
  return <BriefingActions controls={useBriefingActions(props)} onReview={onReview} />;
}

test('review is explicit, snooze survives re-render and opt-out cannot leak across account epochs', () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const review = jest.fn();
  const render = patch => act(() => root.render(<Harness {...inputs} {...patch} onReview={review} />));
  const rows = () => host.querySelectorAll('section').length;
  const click = label => act(() => [...host.querySelectorAll('button')].find(b=>b.textContent===label).click());
  try {
    render({});
    expect(rows()).toBe(3);
    expect(host.textContent).not.toContain('Never render me');
    click('Snooze until tomorrow');
    render({});
    expect(rows()).toBe(2);
    click('Dismiss');
    expect(rows()).toBe(1);
    render({today:'2026-12-17'});
    expect(rows()).toBe(2);
    expect(review).not.toHaveBeenCalled();
    click('Reset suggestions');
    expect(rows()).toBe(3);
    click('Subscriptions');
    expect(review).toHaveBeenCalledWith('Subscriptions');
    act(() => host.querySelector('input').click());
    expect(rows()).toBe(0);
    render({owner:'B',generation:2});
    expect(rows()).toBe(3);
    render({generation:3});
    expect(rows()).toBe(3);
    for (const patch of [{visible:false},{open:false},{permitted:false}]) {
      render(patch);
      expect(rows()).toBe(0);
    }
  } finally { act(()=>root.unmount()); }
});
