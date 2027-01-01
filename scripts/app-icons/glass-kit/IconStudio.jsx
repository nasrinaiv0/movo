import React, { useCallback, useEffect, useState } from 'react';
import GlassSurface, { GlassGroup, GlassLens, GlassScene, material } from './GlassSurface';
import { paths } from './Wallet';
import PhotoGlass from './PhotoGlass';
import dunes from './Dunes.webp';
import wallet from '../glass/Wallet.png';
import apple from '../glass/AppStore.png';
import play from '../glass/GooglePlay.png';

const mask = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><path d="' +
  paths.outline + paths.clasp + '"/></svg>');
const colors = [
  ['Dunes', dunes], ['Pine', '#0a4938'], ['Graphite', '#191a1e'], ['Iris', '#565087'],
  ['Clay', '#965544'], ['Porcelain', '#dedbd2'],
];
const assets = [
  ['Transparent layer', '1024', wallet, 'MOVO-Apple-Transparent-Layer-1024.png'],
  ['App Store', '1024', apple, 'MOVO-App-Store-1024.png'],
  ['Google Play', '512', play, 'MOVO-Google-Play-512.png'],
];

export default function IconStudio() {
  const [tab, setTab] = useState(0);
  const [background, setBackground] = useState(colors[0][1]);
  const [selected, setSelected] = useState(0);
  const [pattern, setPattern] = useState(true);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');
  const [frosted, setFrosted] = useState(true);
  const photo = background === dunes || background.startsWith('blob:');
  const choose = useCallback(value => {
    setBackground(value);
    setError('');
  }, []);
  useEffect(() => () => {
    if (background.startsWith('blob:')) URL.revokeObjectURL(background);
  }, [background]);
  const badImage = useCallback(() => {
    setBackground(colors[1][1]);
    setError('Couldn’t read that image. Try a JPEG, PNG or WebP.');
  }, []);
  const loadPhoto = event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return badImage();
    choose(URL.createObjectURL(file));
    setSelected(0);
    setTab(0);
  };
  const [name, size, source, filename] = assets[selected];
  const opaque = selected === 1;
  const lens = photo && !opaque && tab !== 2;
  const views = ['Wallet', 'Clasp', 'Home screen'];
  return (
    <GlassScene className="studio" appearance="dark" adaptive={false} specular={false}>
      <header><strong>MOVO</strong><span>Icon studio</span></header>
      <main>
        <section className="display" aria-label="Icon preview">
          <div className={'stage view-' + tab} style={photo
            ? { backgroundImage: 'url(' + background + ')' } : { backgroundColor: background }}>
            {!photo && pattern && <div className="ribbon" />}
            <div className={'art' + (opaque ? ' solid' : '')}>
              {!photo && pattern && !opaque && tab !== 2 && <GlassSurface
                shape={mask} width="100%" height="100%" {...material}
                style={{ position: 'absolute', inset: 0, opacity: .22 }} />}
              {lens ? <PhotoGlass photo={background} art={source} enabled={frosted} onError={badImage} /> :
                <img src={source} alt={'MOVO wallet, ' + views[tab] + ' view'} />}
            </div>
          </div>
          <GlassSurface className="mode" width="100%" height={54} borderRadius={31}>
            <nav aria-label="Magnification">
              {views.map((label, i) => <button key={label} aria-pressed={tab === i}
                onClick={() => setTab(i)}>{label}</button>)}
            </nav>
            <GlassLens value={tab} onChange={setTab} />
          </GlassSurface>
        </section>
        <aside>
          <h1>Frosted glass</h1>
          <p>{opaque ? 'Apple’s default icon uses a solid graphite background.' :
            lens ? 'Switch the live effect off to compare the transparent PNG with the refracted view.' :
              'The clear clasp lets the edge of the wallet show through.'}</p>
          <div className="options">
            <h2>Background</h2>
            <label className="upload">Choose photo
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={loadPhoto} />
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="swatches">
            {colors.map(([label, value]) => <button key={label} style={value === dunes
              ? { backgroundImage: 'url(' + dunes + ')' } : { backgroundColor: value }}
              aria-label={label} title={label} aria-pressed={background === value}
              onClick={() => choose(value)} />)}
            <label className="custom" title="Custom color" style={{ backgroundColor: custom }}>+
              <input type="color" aria-label="Custom color" value={custom || '#0a4938'}
                onChange={event => { setCustom(event.target.value); choose(event.target.value); }} />
            </label>
          </div>
          {lens ? <label className="ribbon-toggle">
            <span>Live refraction</span>
            <input type="checkbox" checked={frosted} onChange={event => setFrosted(event.target.checked)} />
          </label> : !photo ? <label className="ribbon-toggle">
            <span>Light across the glass</span>
            <input type="checkbox" checked={pattern} onChange={event => setPattern(event.target.checked)} />
          </label> : <small>Photos stay on this device.</small>}
          <h2>PNG export</h2>
          <div className="options-frame">
            <GlassGroup merge={3} className="picker">
              {assets.map(([title, pixels, , file], i) =>
                <GlassSurface key={file} width="100%" height={52} borderRadius={18}>
                  <button aria-pressed={selected === i} onClick={() => setSelected(i)}>
                    <span>{title}</span><small>{pixels} px</small>
                  </button>
                </GlassSurface>)}
            </GlassGroup>
          </div>
          <a className="download" href={source} download={filename}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
            </svg>
            Download {name === 'Transparent layer' ? 'transparent PNG' : name + ' PNG'}
          </a>
          <small aria-live="polite">{size} × {size} · {opaque ? 'Opaque graphite' : 'Transparent'} · Icon only</small>
        </aside>
      </main>
    </GlassScene>
  );
}
