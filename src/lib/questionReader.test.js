import { readFileSync } from 'fs';
import path from 'path';
import { CATEGORIES, PERIODS, READ_TIMEOUT_MS, TOPICS, questionReaderStatus, readQuestion, understood } from './questionReader';
import { MovoNative } from './native';
import { nativePlatform } from './platform';

jest.mock('./native', () => ({ MovoNative: { questionReaderStatus: jest.fn(), readQuestion: jest.fn(), cancelQuestion: jest.fn() } }));
jest.mock('./platform', () => ({ ...jest.requireActual('./platform'), nativePlatform: jest.fn() }));

const file = (name) => readFileSync(path.join(process.cwd(), name), 'utf8');
const swift = file('ios/App/App/QuestionReader.swift');
const pick = (over) => ({ specific: 'no', topic: 'spending', period: 'none', category: 'none', ...over });

beforeEach(() => {
  nativePlatform.mockReturnValue('ios');
  MovoNative.questionReaderStatus.mockReset().mockResolvedValue({ status: 'ready' });
  MovoNative.readQuestion.mockReset().mockResolvedValue({ choice: pick({ period: 'thisWeek', category: 'food' }) });
  MovoNative.cancelQuestion.mockReset().mockResolvedValue();
});
afterEach(() => jest.useRealTimers());

test('the iPhone and MOVO share the same word lists', () => {
  const lists = [...swift.matchAll(/\.anyOf\((\[[^\]]+\])\)/g)].map(match => JSON.parse(match[1]));
  expect(lists).toEqual([['no', 'yes'], TOPICS, PERIODS, CATEGORIES]);
});

test('only the model on the device is used, and iOS versions without it still open MOVO', () => {
  expect(swift).toContain('SystemLanguageModel.default');
  expect(swift).not.toMatch(/PrivateCloudCompute|LanguageModelExecutor|logFeedbackAttachment|URLSession|UserDefaults|print\(|NSLog|os_log|Logger/);
  const project = file('ios/App/App.xcodeproj/project.pbxproj');
  expect(project).toMatch(/FoundationModels\.framework in Frameworks \*\/ = \{[^}]*ATTRIBUTES = \(Weak/);
  expect(project).toContain('QuestionReader.swift in Sources');
  expect(file('.github/workflows/ios-build.yml')).toContain('FoundationModels');
});

test.each([
  [pick(), { topic: 'spending', period: null, category: null }],
  [pick({ period: 'lastMonth', category: 'transport' }), { topic: 'spending', period: 'lastMonth', category: 'transport' }],
  [pick({ topic: 'bills', period: 'thisWeek', category: 'bills' }), { topic: 'bills', period: 'thisWeek', category: null }],
  [pick({ topic: 'purchase', specific: 'yes', category: 'shopping' }), { topic: 'purchase', period: null, category: null }],
])('reads %j', (raw, choice) => expect(understood(raw)).toEqual(choice));

test.each([
  pick({ topic: 'other' }), pick({ specific: 'yes' }), pick({ period: 'another' }), pick({ category: 'another' }),
  pick({ topic: 'income', category: 'food' }), pick({ topic: 'balance', period: 'lastMonth' }), pick({ topic: 'bills', period: 'lastMonth' }),
  pick({ topic: 'invented' }), pick({ specific: undefined }), { topic: 'spending' }, 'spending', null, undefined,
])('gives no answer instead of a wider total for %j', (raw) => expect(understood(raw)).toBeNull());

test('sends the question and the language, and nothing else', async () => {
  await expect(readQuestion('  Pinagkagastusan ko sa pagkain?  ', 'fil-PH-u-nu-latn').answer).resolves.toEqual({ topic: 'spending', period: 'thisWeek', category: 'food' });
  expect(MovoNative.readQuestion.mock.calls).toEqual([[{ question: 'Pinagkagastusan ko sa pagkain?', language: 'fil-PH' }]]);
});

test('is never asked outside the iPhone app or with codes and passwords', async () => {
  await expect(readQuestion('My OTP is 123456, how much did I spend?', 'en').answer).resolves.toBeNull();
  await expect(readQuestion('x'.repeat(301), 'en').answer).resolves.toBeNull();
  for (const platform of ['web', 'android']) {
    nativePlatform.mockReturnValue(platform);
    await expect(readQuestion('How am I doing?', 'en').answer).resolves.toBeNull();
    await expect(questionReaderStatus('en')).resolves.toBeNull();
  }
  expect(MovoNative.readQuestion).not.toHaveBeenCalled();
  expect(MovoNative.questionReaderStatus).not.toHaveBeenCalled();
});

test('an error, a cancel or a slow model gives no answer', async () => {
  MovoNative.readQuestion.mockRejectedValueOnce(new Error('UNIMPLEMENTED'));
  await expect(readQuestion('How am I doing?', 'en').answer).resolves.toBeNull();
  jest.useFakeTimers();
  MovoNative.readQuestion.mockReturnValue(new Promise(() => {}));
  const cancelled = readQuestion('How am I doing?', 'en');
  cancelled.cancel(); cancelled.cancel();
  await expect(cancelled.answer).resolves.toBeNull();
  const slow = readQuestion('How am I doing?', 'en');
  jest.advanceTimersByTime(READ_TIMEOUT_MS);
  await expect(slow.answer).resolves.toBeNull();
  expect(MovoNative.cancelQuestion).toHaveBeenCalledTimes(2);
});

test('an app build without the reader counts as not available', async () => {
  await expect(questionReaderStatus('de-DE')).resolves.toBe('ready');
  MovoNative.questionReaderStatus.mockRejectedValueOnce(new Error('UNIMPLEMENTED'));
  await expect(questionReaderStatus('de-DE')).resolves.toBeNull();
});
