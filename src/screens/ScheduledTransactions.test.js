import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ScheduledTransactions from './ScheduledTransactions';
import { requestPaymentNotificationPermission } from '../lib/paymentNotifications';
import { saveReminderPreferences } from '../lib/paymentReminderCenter';

jest.mock('../lib/paymentNotifications', () => ({ requestPaymentNotificationPermission: jest.fn() }));
jest.mock('../lib/paymentAttempts', () => ({ listPaymentAttempts: async () => [] }));
jest.mock('../lib/scheduledTransactions', () => ({ listScheduledTransactions: async () => [] }));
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
