import React from 'react';
import { t as tr } from '../lib/i18n';
import AppleLicense from './AppleLicense';

// Reading a document does not grant consent. SetupAgreement records that separately.
export default function LegalLinks({ onOpenLegal }) {
  if (!onOpenLegal) return null;
  return <footer className="setup-legal-links">
    <button type="button" onClick={() => onOpenLegal('TermsOfService')}>{tr('Terms of Service')}</button>
    <button type="button" onClick={() => onOpenLegal('PrivacyPolicy')}>{tr('Privacy Policy')}</button>
    <AppleLicense />
  </footer>;
}
