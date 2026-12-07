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

test('release preflight shows missing configuration before selecting artwork',()=>{
  const html=renderToStaticMarkup(<OwnerBranding payload={{approved:[],drafts:[],playPreflight:{mode:'manual',error:'play_version_floor_missing'}}}/>);
  expect(html).toContain('Google Play version preflight');
  expect(html).toContain('MOVO_PLAY_VERSION_FLOOR');
  expect(html).toContain('Blocked');
  expect(html).not.toContain('Version check passed');
});
