// Read-only, local derivation. Do not persist candidates or send them to a provider.
type Scope = { owner: string | null; generation: number; today: string };
type Context = Scope & {
  enabled: boolean; visible: boolean; permitted: boolean;
  completed?: string[]; dismissed?: string[]; snoozed?: Record<string, string>;
};
type Signals = { relevance: number; urgency: number; practicalBenefit: number; confidence: number; fatigue: number };
type Summary = {
  renewals?: { next: string }[];
  plans?: { target: number; saved: number }[];
  limits?: { level: string; alert_percent?: number; monthly_limit: number; spent: number }[];
};
export type Insight = Scope & Signals & {
  id: string; kind: 'renewal' | 'limit' | 'milestone'; dueAt?: string; expiresAt: string;
  source: 'subscriptions' | 'limits' | 'plans'; action: 'Subscriptions' | 'spendingLimits' | 'plans';
  explanation: string; dedupeKey: string;
};

// Compare civil dates, not elapsed hours across DST. Expiration includes the named day.
function civilDay(key: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return NaN;
  const date = new Date(key + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === key ? date.getTime() / 86400000 : NaN;
}

export function matchesWorkspace(user: string | null, preferences: string | null, records: string | null, cloud: boolean) {
  return user === preferences && user === records && (!cloud || user !== null);
}

export function canOfferBriefing(now: Date, cadence: 'daily' | 'weekly' | 'off', last: string) {
  if (!Number.isFinite(now.getTime()) || now.getHours() < 7 || now.getHours() >= 22) return false;
  const day = [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
  return last !== day && (cadence === 'daily' || (cadence === 'weekly' && now.getDay() === 1));
}

export function scoreInsight({relevance, urgency, practicalBenefit, confidence, fatigue}: Signals) {
  const values = [relevance, urgency, practicalBenefit, confidence, fatigue];
  if (!values.every(n => Number.isFinite(n) && n >= 0 && n <= 100)) return 0;
  return Math.min(100, Math.max(0, (30*relevance + 25*urgency + 30*practicalBenefit + 15*confidence - 20*fatigue) / 100));
}

export function candidatesFor({ owner, generation, today }: Scope, summary: Summary): Insight[] {
  const day = civilDay(today);
  if (!Number.isFinite(day)) return [];
  const base = { owner, generation, today, expiresAt: today, fatigue: 0, confidence: 95 };
  const rows: Insight[] = [];
  let dueAt = '';
  for (const renewal of summary.renewals || []) {
    const days = civilDay(renewal?.next) - day;
    if (days >= 0 && days <= 7 && (!dueAt || renewal.next < dueAt)) dueAt = renewal.next;
  }
  if (dueAt) rows.push({ ...base, kind:'renewal', id:'renewals', dedupeKey:'renewals', source:'subscriptions',
    action:'Subscriptions', dueAt, relevance:90, urgency:100 - 10*(civilDay(dueAt)-day), practicalBenefit:85,
    explanation:'A tracked subscription is due within seven days.' });

  if (summary.limits?.some(l => l && Number.isFinite(l.monthly_limit) && l.monthly_limit > 0 &&
      Number.isFinite(l.spent) && l.spent > 0 &&
      l.spent * 100 >= l.monthly_limit * (l.level === 'over' ? 100 : Math.max(1, Number(l.alert_percent) || 80)) && ['warn','over'].includes(l.level))) {
    rows.push({ ...base, kind:'limit', id:'limits', dedupeKey:'limits', source:'limits', action:'spendingLimits',
      relevance:95, urgency:65, practicalBenefit:90, explanation:'A spending limit has reached your alert threshold.' });
  }
  if (summary.plans?.some(p => p && Number.isFinite(p.target) && p.target > 0 && Number.isFinite(p.saved) && p.saved >= p.target)) {
    rows.push({ ...base, kind:'milestone', id:'goals', dedupeKey:'goals', source:'plans', action:'plans',
      relevance:85, urgency:10, practicalBenefit:65, explanation:'Your records show a savings goal at its target.' });
  }
  return rows;
}

const compare = (a:string, b:string) => a < b ? -1 : a > b ? 1 : 0;

export function rankInsights(ctx: Context, rows: Insight[]) {
  const day = civilDay(ctx.today);
  if (!ctx.enabled || !ctx.visible || !ctx.permitted || !Number.isFinite(day) ||
      !Number.isSafeInteger(ctx.generation) || ctx.generation < 0) return [];
  const seen = new Set([...(ctx.completed || []), ...(ctx.dismissed || [])]);
  const eligible = rows.filter(row =>
    row.owner === ctx.owner && row.generation === ctx.generation && row.today === ctx.today &&
    civilDay(row.expiresAt) >= day && (row.dueAt === undefined || civilDay(row.dueAt) >= day) &&
    !seen.has(row.dedupeKey) && !(civilDay(ctx.snoozed?.[row.dedupeKey] || '') > day)
  ).map(row => {
    const score = scoreInsight(row);
    return { ...row, score, priority: score >= 70 ? 'high' : 'normal' };
  }).filter(row => row.score >= 45);
  eligible.sort((a,b) => b.score - a.score || compare(a.dueAt || '~', b.dueAt || '~') || compare(a.id,b.id));
  const result = [];
  for (const row of eligible) {
    if (seen.has(row.dedupeKey)) continue;
    seen.add(row.dedupeKey);
    result.push(row);
    if (result.length === 3) break;
  }
  return result;
}
