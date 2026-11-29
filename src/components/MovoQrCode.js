import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { LOGO_TONES, MARK_PATHS } from './MovoLogo';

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

export default function MovoQrCode({ value, size, className, title }) {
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
