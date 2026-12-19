import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import usePlanning from '../lib/usePlanning';
import { listLoans, listGoalAllocations } from '../lib/obligationsRepository';

jest.mock('../lib/billsRepository', () => ({ listBillPayments: async () => [], listOccurrences: async () => [] }));
jest.mock('../lib/obligationsRepository', () => ({
  listGoals: async () => [{ id: 'goal' }], listGoalAllocations: jest.fn(async () => []),
  listLoans: jest.fn(), listReceivables: async () => [], listPlanAllocations: async () => [],
}));

test('A → B → A excludes previous results during render and discards stale requests before dependent reads', async () => {
  const prior = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.createElement('div'));
  const accountsView = [];
  const renders = [];
  const pending = [];
  listLoans.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  function Probe({ id, epoch, ready }) {
    const p = usePlanning({ session: { user: { id } }, workspaceEpoch: epoch, workspaceReady: ready, accountsView, cloudMode: true });
    renders.push([id, p.loaded, p.loans.map(row => row.id)]);
    return null;
  }
  const draw = (id, epoch, ready = true) => act(async () => { root.render(<Probe id={id} epoch={epoch} ready={ready} />); });
  try {
    await draw('A', 1);
    await act(async () => pending[0]([{ id: 'old' }]));
    expect(renders.at(-1)).toEqual(['A', true, ['old']]);
    await draw('B', 2);
    expect(renders.at(-1)).toEqual(['B', false, []]);
    await draw('A', 3);
    expect(renders.at(-1)).toEqual(['A', false, []]);
    await act(async () => pending[2]([{ id: 'new' }]));
    await act(async () => pending[1]([{ id: 'private' }]));
    expect(renders.at(-1)).toEqual(['A', true, ['new']]);
    expect(listGoalAllocations).toHaveBeenCalledTimes(2);
    await draw('A', 3, false);
    expect(renders.at(-1)).toEqual(['A', false, []]);
    expect(JSON.stringify(renders)).not.toContain('private');
  } finally {
    act(() => root.unmount());
    globalThis.IS_REACT_ACT_ENVIRONMENT = prior;
  }
});
