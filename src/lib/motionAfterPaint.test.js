import { afterPaint } from './motion';

describe('afterPaint', () => {
  let frames;
  beforeEach(() => { jest.useFakeTimers(); frames = []; jest.spyOn(window, 'requestAnimationFrame').mockImplementation(fn => frames.push(fn)); });
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  test('runs right after the painted frame, once', () => {
    const task = jest.fn();
    afterPaint(task);
    expect(task).not.toHaveBeenCalled();
    frames.forEach(fn => fn());
    jest.advanceTimersByTime(0);
    expect(task).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(5000);
    expect(task).toHaveBeenCalledTimes(1);
  });

  test('does not wait for a browser that paints nothing, and a late frame does not run it again', () => {
    const task = jest.fn();
    afterPaint(task);
    jest.advanceTimersByTime(60);
    expect(task).toHaveBeenCalledTimes(1);
    frames.forEach(fn => fn());
    jest.advanceTimersByTime(5000);
    expect(task).toHaveBeenCalledTimes(1);
  });
});
