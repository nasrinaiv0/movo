import React from 'react';
import { lazyScreen } from '../lib/lazyScreen';
import './QrCode.css';

/** MovoQrCode without its encoder and store artwork in the first download: only Refer MOVO and Friend invites draw one. */
const QrCode = lazyScreen(() => import('./MovoQrCode'), { placeholder: <span className="movo-qr-wait" aria-hidden="true" /> });
export default QrCode;
