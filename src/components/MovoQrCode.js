import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { LOGO_TONES, MARK_PATHS } from './MovoLogo';
import Icon from './Icon';
import { t as tr } from '../lib/i18n';
import { pushBackLayer } from '../lib/backNavigation';
import { attachQrDialog } from '../lib/qrZoom';
import { roundStoreQr } from './roundStoreQr';
import storeLogos from './storeQrLogos.json';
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

// Store identifiers in the download UI only. The original PNG bytes stay
// embedded, so the codes have no external dependencies or tracking requests.
// https://developer.apple.com/assets/elements/icons/app-store-s/app-store-s-96x96.png
// https://www.gstatic.com/images/branding/product/1x/play_prism_96dp.png
const stores = {
  ios: { ink: '#154999', logo: storeLogos.ios },
  android: { ink: '#00624e', logo: storeLogos.android },
};
function storeIcon(src) {
  return 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-4 -4 104 104">' +
    `<image width="96" height="96" xlink:href="${src}"/></svg>`
  );
}

const BrandedQrSvg = React.memo(function BrandedQrSvg({ value, size, className, title, store }) {
  const variant = stores[store];
  const logoSize = Math.round(size * (variant ? 0.18 : 0.16));

  return <QRCodeSVG
    ref={variant ? roundStoreQr : undefined}
    value={value}
    size={size}
    className={className}
    title={title}
    level="H"
    marginSize={4}
    bgColor="#ffffff"
    fgColor={variant?.ink || '#121512'}
    imageSettings={{ src: variant ? storeIcon(variant.logo) : logo, width: logoSize, height: logoSize, excavate: true }}
  />;
});

function QrViewer({ value, size, className, buttonClassName = '', title, store }) {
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
      <BrandedQrSvg value={value} size={size} className={className} title={title} store={store} />
    </button>
    {open && <dialog ref={dialogRef} className="movo-qr-dialog" data-store={store} aria-label={tr('QR code enlarged')} aria-modal="true">
      <div className="movo-qr-dialog-content">
        <div className="movo-qr-dialog-header">
          <h2>{label}</h2>
          <button type="button" className="movo-qr-dialog-close" aria-label={tr('Close enlarged QR code')} onClick={() => setOpen(false)}><Icon name="close" size={22} /></button>
        </div>
        <BrandedQrSvg value={value} size={size} title={title} store={store} />
        {store && <p className="movo-qr-dialog-hint">{tr('Scan with the phone’s camera to get MOVO.')}</p>}
      </div>
    </dialog>}
  </>;
}

export default function MovoQrCode(props) {
  // Replacing or revoking the payload must not leave a previous code open.
  return <QrViewer key={props.value} {...props} />;
}
