const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const root = path.join(__dirname, '..', 'build');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'asset-manifest.json'), 'utf8'));
const worker = fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8');
const types = {
  '.html': 'text/html', '.js': 'javascript', '.mjs': 'javascript', '.css': 'text/css',
  '.txt': 'text/plain', '.json': 'application/json', '.woff': 'woff', '.woff2': 'woff', '.ttf': 'font',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.bin': 'application/octet-stream', '.gz': 'gzip',
};
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function filesIn(folder) {
  const directory = path.join(root, folder);
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
    const name = folder + '/' + item.name;
    return item.isDirectory() ? filesIn(name) : item.isFile() ? ['/' + name] : [];
  });
}
function asset(name) {
  const bytes = fs.readFileSync(path.join(root, name));
  return [name, types[path.extname(name)], bytes.length, sha256(bytes)];
}

// Decorative Galaxy sheets have distinct CRA manifest names from Plush.
// Keep them in the digest-verified artwork cache on demand. First launch and
// worker upgrades should not depend on downloading every premium outfit.
const atlas = name => /^\/static\/media\/atlas_[a-z]+\.[a-f0-9]+\.webp$/.test(name);
const clip = name => /^\/static\/media\/atelier-[a-z]+-wave\.[a-f0-9]+\.webp$/.test(name);
// How soft light falls on each 3D companion. It loads only when that companion is shown.
const light = name => /^\/static\/media\/light-[a-z]+\.[a-f0-9]+\.bin$/.test(name);
const galaxy = name => /^\/static\/media\/galaxy-[a-z-]+\.[a-f0-9]+\.webp$/.test(name);
const shell = [
  '/index.html', '/splash.js', '/scrollbars.css', '/manifest.json', '/favicon.png', '/icon-192.png', '/icon-512.png',
  '/apple-touch-icon.png', '/movo-christmas-full.webp', '/movo-christmas-full-tall.webp',
  '/movo-welcome-v1.webp',
  ...['/third-party-notices.txt'].filter(name => fs.existsSync(path.join(root, name))),
  ...filesIn('seasons').filter(name => name === '/seasons/christmas-wide.webp' || /^\/seasons\/[a-z-]+(?:\.svg|\.css|-small\.webp)$/.test(name)),
  ...filesIn('shadow').filter(name => /^\/shadow\/[a-z-]+\.png$/.test(name)),
  ...filesIn('fonts').filter(name => /^\/fonts\/nunito(?:-[a-z-]+\.woff2|\.css)$/.test(name)),
  ...filesIn('brands/offline').filter(name => /\.(?:png|jpg|svg|webp)$/.test(name)),
  ...Object.values(manifest.files).filter(name =>
    /^\/static\/(?:js|css|media)\/[\w.-]+\.(?:js|css|woff2?|ttf|png|svg|webp)$/.test(name) &&
    !atlas(name) && !galaxy(name) && !clip(name) && !/^\/static\/(?:js|css)\/movo-owner\./.test(name)),
];
const artwork = [
  ...filesIn('seasons').filter(name => /^\/seasons\/(winter|spring|summer|autumn)(?:-wide)?\.webp$/.test(name)),
  ...Object.values(manifest.files).filter(galaxy),
  ...Object.values(manifest.files).filter(clip),
  ...Object.values(manifest.files).filter(atlas),
  ...Object.values(manifest.files).filter(light),
  ...filesIn('card-art').filter(name => /\.(?:webp|mp4)$/.test(name)),
  ...filesIn('wallpapers').filter(name => /\.(?:webp|jpg|png|mp4)$/.test(name)),
  ...filesIn('mascot').filter(name => /\.(?:jpg|png|bin)$/.test(name)),
  ...filesIn('ocr').filter(name => /\.(?:m?js|gz)$/.test(name)),
];
const assets = [...new Set(shell)].sort().map(asset);
const optional = artwork.sort().map(asset);
const revision = sha256(JSON.stringify([worker, assets, optional])).slice(0, 24);
fs.writeFileSync(path.join(root, 'sw.js'),
  `const REVISION = ${JSON.stringify(revision)};\nconst SHELL = ${JSON.stringify(assets)};\nconst ARTWORK = ${JSON.stringify(optional)};\n` + worker);
console.log('Offline app shell prepared with', assets.length, 'bundled resources.');
