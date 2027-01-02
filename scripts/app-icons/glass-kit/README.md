# MOVO glass icon studio

Open `MOVO-Glass-Studio.html` from the separate kit download in a browser. The page runs offline. Choose a local photo or the dune sample, switch **Live refraction** on and off, and select **Clasp** to inspect the rounded end. **Home screen** shows the mark at 72 CSS pixels. The colored swatches let you inspect the transparent layer against a solid fill or a light band.

The three PNG downloads keep their original bytes. They exclude the preview photo and controls. The original green MOVO wallet has a transparent background and translucent folds, clasp and snap. The Apple default has a light opaque base. The Apple foreground and the Play image carry alpha. Neither standard launcher includes fireworks. A static PNG can transmit color. Blurring or bending content behind it requires a renderer.

## React components

This standalone tool uses React 19 and MOVO's installed `@moerat/liquid-glass` 0.1.0. It has no import in MOVO’s application entry points. To reproduce the same appearance, use MOVO's locked dependencies and the existing installation step that sets the glass finish.

```jsx
import React, { useState } from 'react';
import GlassSurface, { GlassGroup, GlassLens, GlassScene, material } from './GlassSurface';

export default function Preview() {
  const [view, setView] = useState(0);
  return (
    <GlassScene>
      <GlassGroup merge={3} style={{ display: 'flex', gap: 12 }}>
        <GlassSurface width={240} height={64}>Wallet</GlassSurface>
        <GlassSurface width={64} height={64}>1×</GlassSurface>
      </GlassGroup>
      <GlassSurface width={320} height={72} borderRadius={40} {...material}>
        <nav style={{ display: 'flex', height: '100%', padding: '0 4px' }}>
          {['Wallet', 'Clasp', 'Home screen'].map((name, i) => (
            <button key={name} style={{ flex: 1 }} aria-pressed={view === i}
              onClick={() => setView(i)}>{name}</button>
          ))}
        </nav>
        <GlassLens value={view} onChange={setView} />
      </GlassSurface>
    </GlassScene>
  );
}
```

- `GlassSurface` accepts an SVG URL through `shape`. The mask clips both the element and the renderer’s canvas. The shared preset keeps tint automatic, frost at 10, depth at 20, dispersion at zero and pointer highlights off. Shine contributes diffuse light. Shadow falls inward.
- `Wallet.jsx` defines the four-pane artwork stage. `PhotoGlass.jsx` samples the photo at the curved edges of those panes, applies the same blur in both browser engines and leaves the rest of the image sharp.
- `IconStudio.jsx` is the interactive example. Local photos are decoded in memory and the browser releases their object URLs on replacement or unmount. The sample dune photograph was generated for this preview.
- The preview demonstrates the material. The system controls the final launcher mask, backing and any native optical treatment on the installed app.

## Rebuild and check

Run these commands from the MOVO repository with its locked packages installed. Playwright and its Chromium and WebKit browsers are needed for the second command. `CHROMIUM_PATH` and `WEBKIT_PATH` can identify existing browser executables.

```sh
node scripts/app-icons/glass-kit/build.cjs > /tmp/MOVO-Glass-Studio.html
node scripts/app-icons/glass-kit/verify.cjs /tmp/MOVO-Glass-Studio.html
```

The check compares texture inside and outside the wallet, exercises the lens and photo picker, resizes between phone and desktop, and compares downloaded PNGs to the files in `../glass`. The preview cannot publish a build, change a launcher or write a photo to a server.
