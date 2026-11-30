import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import OwnerBranding from './OwnerBranding';

test.each([
  ['branding_disabled', 'Setup required'],
  ['branding_storage_unavailable', 'Private storage unavailable'],
  ['owner_data_unavailable', 'App Branding is temporarily unavailable'],
])('shows useful status and hides upload and history while branding returns %s', (error, label) => {
  const html = renderToStaticMarkup(<OwnerBranding error={error} payload={null} refresh={() => {}} />);
  expect(html).toContain(label);
  expect(html).not.toContain('Upload seasonal master');
  expect(html).not.toContain('No versions available');
});

test('shows upload and accurate empty history when the module is ready', () => {
  const html = renderToStaticMarkup(<OwnerBranding payload={{ approved: [], drafts: [] }} />);
  expect(html).toContain('Upload seasonal master');
  expect(html).toContain('No versions available');
});
