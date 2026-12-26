import React from 'react';
import { t as tr } from '../lib/i18n';

/** Shown wherever outside brand icons identify a service, bank or coin. */
export default function BrandNotice() {
  return <p className="form-note brand-notice">{tr('Brand names and logos are trademarks of their respective owners and are shown only to identify each service. MOVO is not affiliated with, endorsed or sponsored by, or advertising for any of these companies.')}</p>;
}
