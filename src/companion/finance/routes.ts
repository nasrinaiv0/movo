import { civilDay, safe } from '../units';
import { bounded, ceiling, monthDate, monthsBetween, rate, targetList } from './assumptions';

export const types = ['education','graduation','travel','wedding','family','vehicle','house','business',
  'emergency','retirement','independence','custom'] as const;
type Kind = typeof types[number];
export type Plan = {
  key: string; code: string; kind: Kind; after: string; slow: number; fast: number;
  name?: string; target?: number; saved?: number; due?: string;
};
type Target = { key: string; name: string; target: number; saved: number; due?: string };
type Frame = {code: string; today: string; goals: unknown[]; plans: unknown[]};
type Stage = Plan & Target & {
  done: boolean; remaining: number; progress: number; missing: boolean;
  early: number | null; late: number | null; required: number | null; start: number | null;
};
const custom = (key: string) => /^custom\/[a-f0-9]{24}$/.test(key);
export const makeKey = () => 'custom/' + Array.from(crypto.getRandomValues(new Uint8Array(12)),
  n => n.toString(16).padStart(2,'0')).join('');
function clean(plan: Plan): Plan {
  if (!plan || typeof plan.key !== 'string' || typeof plan.after !== 'string' ||
      !types.includes(plan.kind) || !/^[A-Z]{3}$/.test(plan.code)) throw Error('invalid_milestone');
  const {key, code, kind, after, slow, fast} = plan;
  bounded(slow);
  bounded(fast,slow);
  const base = {key, code, kind, after, slow, fast};
  // Linked goals and plans always use the live name, amounts and due date.
  if (/^(goals|plans)\/.{1,160}$/.test(key)) return base;
  if (!custom(key) || !plan.name?.trim() || plan.name.length > 80 ||
      plan.target == null || plan.saved == null) throw Error('invalid_milestone');
  if (plan.due) civilDay(plan.due);
  return {...base, name:plan.name.trim().replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' '),
    target:bounded(plan.target,1), saved:bounded(plan.saved), due:plan.due || ''};
}

function monthsLeft(today: string, due: string) {
  if (due <= today) return 0;
  const n = monthsBetween(today,due);
  if (n > 1200) return null;
  return monthDate(today,n) <= due ? n : n - 1;
}

// Contributions are on monthly anniversaries with the first one next month.
// Dependencies delay the first payment until the preceding stage has finished.
export function journey(f: Frame, items: Plan[] = []): Stage[] {
  civilDay(f.today);
  const stages = new Map<string, Stage>();
  const overrides = new Map<string, Plan>();
  const goals: Target[] = targetList(f);
  for (const plan of items.map(clean)) {
    if (plan.code !== f.code) continue;
    if (overrides.has(plan.key)) throw Error('duplicate_milestone');
    overrides.set(plan.key,plan);
    if (custom(plan.key) && plan.name && plan.target && plan.saved != null) {
      goals.push({...plan, name:plan.name, target:plan.target, saved:plan.saved});
    }
  }
  for (const g of goals) {
    if (stages.has(g.key)) throw Error('duplicate_goal');
    if (g.due) civilDay(g.due);
    const p = overrides.get(g.key);
    const remaining = Math.max(0,bounded(g.target) - bounded(g.saved));
    const done = g.target > 0 && remaining === 0;
    stages.set(g.key,{...g,code:f.code,kind:p?.kind || 'custom',after:p?.after || '',slow:p?.slow || 0,
      fast:p?.fast || 0,remaining,done,progress:rate(Math.min(g.target,g.saved),g.target) || 0,missing:false,
      early:null,late:null,required:null,start:null});
  }
  const visited = new Set<string>(), active = new Set<string>(), ordered: Stage[] = [];
  function visit(row: Stage) {
    if (active.has(row.key)) throw Error('milestone_cycle');
    if (visited.has(row.key)) return;
    active.add(row.key);
    const parent = stages.get(row.after);
    if (parent) visit(parent);
    row.missing = !!row.after && (!parent || parent.missing);
    row.start = row.after ? parent?.late ?? null : 0;
    const eta = (delay: number | null, contribution: number) => {
      if (row.done) return 0;
      if (delay == null || !row.target || !contribution) return null;
      const n = safe(delay + ceiling(row.remaining,1,contribution));
      return n <= 1200 ? n : null;
    };
    row.early = eta(row.after ? parent?.early ?? null : 0,row.fast);
    row.late = eta(row.start,row.slow);
    const available = row.due && monthsLeft(f.today,row.due);
    if (available && row.start != null && available > row.start && row.target)
      row.required = ceiling(row.remaining,1,available-row.start);
    active.delete(row.key);
    visited.add(row.key);
    ordered.push(row);
  }
  stages.forEach(visit);
  return ordered;
}

export function updateJourney(f: Frame, items: Plan[], key: string, next: Plan | null) {
  const others = items.filter(r => r.code !== f.code || r.key !== key);
  if (!next && custom(key) && others.some(r => r.code === f.code && r.after === key))
    throw Error('has_dependents');
  if (next) {
    if (next.key !== key || next.code !== f.code) throw Error('wrong_currency');
    others.push(clean(next));
  }
  const rows = journey(f,others);
  if (next && !rows.some(row => row.key === key && !row.missing)) throw Error('missing_dependency');
  return others;
}
