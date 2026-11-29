import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { LOGO_TONES, MARK_PATHS } from './MovoLogo';
import Icon from './Icon';
import { t as tr } from '../lib/i18n';
import { pushBackLayer } from '../lib/backNavigation';
import { attachQrDialog } from '../lib/qrZoom';
import './MovoQrCode.css';

const { light, mid, dark } = LOGO_TONES.color;
// Embed the mark so the same SVG works offline and when serialized for PNG sharing.
const logo = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -20 144 144">' +
  `<path fill="${dark}" d="${MARK_PATHS.body}"/>` +
  `<path fill="${light}" d="${MARK_PATHS.flapLeft}"/>` +
  `<path fill="${mid}" d="${MARK_PATHS.flapRight} ${MARK_PATHS.clasp}"/>` +
  `<circle fill="${light}" cx="94" cy="76" r="5"/>` +
  '</svg>'
);

function BrandedQrSvg({ value, size, className, title }) {
  const logoSize = Math.round(size * 0.16);

  return <QRCodeSVG
    value={value}
    size={size}
    className={className}
    title={title}
    level="H"
    marginSize={4}
    bgColor="#ffffff"
    fgColor="#121512"
    imageSettings={{ src: logo, width: logoSize, height: logoSize, excavate: true }}
  />;
}

function QrViewer({ value, size, className, buttonClassName = '', title }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const dialogRef = useRef(null);
  const label = title || tr('QR code enlarged');
  useEffect(() => {
    if (!open) return undefined;
    return attachQrDialog(dialogRef.current, triggerRef.current, () => setOpen(false), pushBackLayer);
  }, [open]);

  return <>
    <button ref={triggerRef} type="button" className={`movo-qr-trigger ${buttonClassName}`.trim()}
      aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <BrandedQrSvg value={value} size={size} className={className} title={title} />
    </button>
    {open && <dialog ref={dialogRef} className="movo-qr-dialog" aria-label={tr('QR code enlarged')} aria-modal="true">
      <div className="movo-qr-dialog-content">
        <div className="movo-qr-dialog-header">
          <h2>{label}</h2>
          <button type="button" className="movo-qr-dialog-close" aria-label={tr('Close enlarged QR code')} onClick={() => setOpen(false)}><Icon name="close" size={22} /></button>
        </div>
        <BrandedQrSvg value={value} size={size} title={title} />
      </div>
    </dialog>}
  </>;
}

export default function MovoQrCode(props) {
  // Replacing or revoking the payload must not leave a previous code open.
  return <QrViewer key={props.value} {...props} />;
}
