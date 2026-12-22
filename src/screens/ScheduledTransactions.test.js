import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ScheduledTransactions from './ScheduledTransactions';
import { setFormatLocale } from '../lib/format';
import { requestPaymentNotificationPermission } from '../lib/paymentNotifications';
import { saveReminderPreferences } from '../lib/paymentReminderCenter';
import { createScheduledTransaction } from '../lib/scheduledTransactions';

jest.mock('../lib/paymentNotifications', () => ({ requestPaymentNotificationPermission: jest.fn() }));
jest.mock('../lib/paymentAttempts', () => ({ listPaymentAttempts: async () => [] }));
jest.mock('../lib/scheduledTransactions', () => ({ listScheduledTransactions: async () => [], createScheduledTransaction: jest.fn() }));
jest.mock('../lib/paymentReminderCenter', () => ({
  getReminderPreferences: async () => ({ enabled: true, push_enabled: false, reminder_days: [0] }),
  listReminderEvents: async () => [],
  saveReminderPreferences: jest.fn(),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

test('reminder switches respect notification permission and keep day selection independent', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ScheduledTransactions c={{ accountsView: [] }} />));
    await act(async () => host.querySelector('.scheduled-reminder-button').click());
    const [reminders, device] = host.querySelectorAll('.reminder-settings-toggle [role="switch"]');
    expect(reminders.getAttribute('aria-checked')).toBe('true');
    expect(device.getAttribute('aria-checked')).toBe('false');
    expect(host.querySelector('.reminder-settings-day input').checked).toBe(true);
    requestPaymentNotificationPermission.mockResolvedValueOnce({ supported: true, granted: false })
      .mockResolvedValueOnce({ supported: true, granted: true });
    await act(async () => device.click());
    expect(device.getAttribute('aria-checked')).toBe('false');
    expect(host.querySelector('[role="alert"]').textContent).toMatch(/Allow notifications/);
    await act(async () => device.click());
    expect(device.getAttribute('aria-checked')).toBe('true');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await act(async () => reminders.click());
    expect(saveReminderPreferences).not.toHaveBeenCalled();
    await act(async () => host.querySelector('.reminder-settings-save').click());
    expect(saveReminderPreferences).toHaveBeenCalledWith(undefined, { enabled:false, push_enabled:true, reminder_days:[0] });
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('the calendar names its days in the language of the app, starting on Monday', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  setFormatLocale('de-DE');
  try {
    await act(async () => root.render(<ScheduledTransactions c={{ accountsView: [] }} />));
    await act(async () => [...host.querySelectorAll('button')].find(button => button.textContent.trim() === 'Calendar').click());
    expect([...host.querySelectorAll('.schedule-calendar > small')].map(day => day.textContent).join('')).toBe('MDMDFSS');
  } finally {
    setFormatLocale('en-PH');
    act(() => root.unmount());
    host.remove();
  }
});

test('a schedule offers the same reminder days, laid out like the reminder settings, and saves the chosen ones', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const set = (field, value) => {
    const prototype = field.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, value);
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  };
  try {
    const accountsView = [{ id: 'bank', name: 'Sample Bank', account_type: 'bank', currency: 'PHP', balance: 100 }];
    await act(async () => root.render(<ScheduledTransactions c={{ accountsView, base: 'PHP' }} />));
    await act(async () => host.querySelector('[aria-label="Schedule transaction"]').click());
    const form = host.querySelector('form');
    // The styles that keep each tick box beside its label only apply inside this class.
    expect(form.classList.contains('reminder-settings-form')).toBe(true);
    const days = [...form.querySelectorAll('.reminder-settings-days-grid .reminder-settings-day')];
    expect(days.map(day => day.textContent)).toEqual(['On due date', '1 day before', '2 days before', '3 days before', '5 days before', '7 days before', '14 days before', '30 days before']);
    expect(days.filter(day => day.querySelector('input').checked).map(day => day.textContent)).toEqual(['On due date', '1 day before', '3 days before']);
    await act(async () => days[7].querySelector('input').click());
    await act(async () => days[1].querySelector('input').click());
    await act(async () => set(form.querySelector('input[maxlength="160"]'), 'Sample rent'));
    await act(async () => set(form.querySelector('input[type="number"]'), '10'));
    await act(async () => set(form.querySelectorAll('select')[1], 'bank'));
    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(createScheduledTransaction).toHaveBeenCalledTimes(1);
    expect(createScheduledTransaction.mock.calls[0][0]).toMatchObject({ title: 'Sample rent', account_id: 'bank', reminder_days: [0, 3, 30] });
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
