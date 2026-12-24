import { privateUtterance } from '../companion/voice/dictation';
import { MovoNative } from './native';
import { nativePlatform } from './platform';

/*
 * Apple's language model on the iPhone (iOS 26 with Apple Intelligence) reads a question MOVO's own word lists do not
 * know. It returns one word from each list below and nothing else; the figures come from MOVO's records. The same
 * lists are in ios/App/App/QuestionReader.swift, and questionReader.test.js keeps them equal.
 */
export const TOPICS = ['other', 'spending', 'income', 'summary', 'topCategories', 'latest', 'balance', 'budget', 'bills', 'safeToSpend', 'savings', 'debt', 'purchase'];
export const PERIODS = ['none', 'today', 'yesterday', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'thisYear', 'another'];
export const CATEGORIES = ['none', 'food', 'transport', 'housing', 'bills', 'shopping', 'health', 'personal_care', 'entertainment', 'travel', 'education', 'financial', 'another'];
export const READ_TIMEOUT_MS = 10000;

const NAMED = PERIODS.filter(period => period !== 'another');
const KINDS = CATEGORIES.filter(category => category !== 'another');
const NOW = ['none', 'today'];
/* What MOVO can answer exactly. A question outside this gets no answer instead of a wider total. */
const ANSWERS = {
  spending: [NAMED, KINDS], income: [NAMED, ['none']], summary: [NAMED, ['none']], topCategories: [NAMED, ['none']],
  latest: [['none'], ['none']], balance: [NOW, ['none']], budget: [['none', 'thisMonth'], KINDS],
  bills: [['none', 'thisWeek', 'thisMonth'], ['none', 'bills']],
  safeToSpend: [['none', 'today', 'thisWeek', 'thisMonth'], ['none']],
  savings: [NOW, ['none', 'financial']], debt: [NOW, ['none', 'financial']],
};

/** The checked choice, or null when the question is not one MOVO can answer from its records. */
export function understood(raw) {
  const { specific, topic, period, category } = raw || {};
  if (!['no', 'yes'].includes(specific) || !TOPICS.includes(topic) || !PERIODS.includes(period) || !CATEGORIES.includes(category)) return null;
  // Whether something is affordable names a product, and MOVO only shows the money that is there.
  if (topic === 'purchase') return { topic, period: null, category: null };
  const answers = ANSWERS[topic];
  if (!answers || specific === 'yes' || !answers[0].includes(period) || !answers[1].includes(category)) return null;
  return {
    topic, period: period === 'none' ? null : period,
    category: category === 'none' || !['spending', 'budget'].includes(topic) ? null : category,
  };
}

export const hasQuestionReader = () => nativePlatform() === 'ios';
const localeOf = language => String(language || 'en').split('-u-')[0];

/** 'ready', 'off', 'downloading', 'language' or 'device'; null outside the iPhone and iPad app. */
export async function questionReaderStatus(language) {
  if (!hasQuestionReader()) return null;
  try { return (await MovoNative.questionReaderStatus({ language: localeOf(language) })).status; }
  catch { return null; }
}

/** Reads one question on this device. `answer` always resolves, with null when it was not understood in time. */
export function readQuestion(text, language) {
  if (!hasQuestionReader() || document.hidden || !privateUtterance(text)) return { answer: Promise.resolve(null), cancel: () => {} };
  let settle;
  let open = true;
  const answer = new Promise(resolve => { settle = resolve; });
  const end = (choice, stop) => {
    if (!open) return;
    open = false;
    clearTimeout(timer);
    if (stop) MovoNative.cancelQuestion().catch(() => {});
    settle(choice);
  };
  const timer = setTimeout(() => end(null, true), READ_TIMEOUT_MS);
  MovoNative.readQuestion({ question: text.trim(), language: localeOf(language) })
    .then(result => end(understood(result?.choice)), () => end(null));
  return { answer, cancel: () => end(null, true) };
}
