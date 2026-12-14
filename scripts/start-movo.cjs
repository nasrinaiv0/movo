'use strict';

// Keep CRA's development compiler, Fast Refresh and URL handling. Its launcher
// only understands webpack-dev-server 4, including two removed middleware hooks.
const fs = require('node:fs');
const { createRequire } = require('node:module');
const cra = createRequire(require.resolve('react-scripts/package.json'));

function serverOptions(config, { host, port }) {
  const { https, static: assets, client, compress, devMiddleware, historyApiFallback, proxy } = config;
  return {
    host, port, static: assets, client, compress, devMiddleware, historyApiFallback, proxy,
    // CRA otherwise permits any Host and sends wildcard CORS headers.
    allowedHosts: 'auto',
    server: typeof https === 'object' && https ? { type: 'https', options: https } : https ? 'https' : 'http',
    setupMiddlewares(middlewares, server) {
      const start = middlewares.findIndex(m => m.name === 'webpack-dev-middleware');
      const guards = middlewares.slice(0, start).map(m => m.name);
      if (start < 0 || !guards.includes('host-header-check') || !guards.includes('cross-origin-header-check')) {
        throw Error('Missing expected webpack-dev-server request checks');
      }
      // Mount both old CRA hooks as routers, never directly on the app before
      // v5's built-in request checks. The eval source map helper reads _stats.
      const { Router } = createRequire(cra.resolve('webpack-dev-server'))('express');
      const before = Router();
      const after = Router();
      config.onBeforeSetupMiddleware({ app: before, get _stats() { return server.stats; } });
      config.onAfterSetupMiddleware({ app: after });
      middlewares.splice(start, 0, { name: 'movo-source-and-proxy', middleware: before });
      // Keep the no-op development worker ahead of the SPA rewrite, which
      // otherwise returns index.html for a worker request with Accept: */*.
      const fallback = middlewares.findIndex(m => m.name === 'connect-history-api-fallback');
      if (fallback <= start) throw Error('Missing webpack development history fallback');
      middlewares.splice(fallback, 0, { name: 'movo-redirect-and-worker', middleware: after });
      return middlewares;
    },
  };
}

async function start() {
  process.env.NODE_ENV = process.env.BABEL_ENV = 'development';
  cra('./config/env');
  const paths = cra('./config/paths');
  const { checkBrowsers } = cra('react-dev-utils/browsersHelper');
  const { choosePort, createCompiler, prepareProxy, prepareUrls } = cra('react-dev-utils/WebpackDevServerUtils');
  const WebpackDevServer = cra('webpack-dev-server');
  if (!cra('react-dev-utils/checkRequiredFiles')([paths.appHtml, paths.appIndexJs])) {
    process.exitCode = 1;
    return;
  }
  await checkBrowsers(paths.appPath, process.stdout.isTTY);
  const host = process.env.HOST || '127.0.0.1';
  const port = await choosePort(host, Number(process.env.PORT || 3000));
  if (port == null) return;
  const pkg = require(paths.appPackageJson);
  const urls = prepareUrls(process.env.HTTPS === 'true' ? 'https' : 'http', host, port, paths.publicUrlOrPath.slice(0, -1));
  const proxy = prepareProxy(pkg.proxy, paths.appPublic, paths.publicUrlOrPath);
  const config = cra('./config/webpackDevServer.config')(proxy, urls.lanUrlForConfig);
  const compiler = createCompiler({
    appName: pkg.name, urls, webpack: cra('webpack'), config: cra('./config/webpack.config')('development'),
    useYarn: fs.existsSync(paths.yarnLockFile), useTypeScript: fs.existsSync(paths.appTsConfig),
  });
  const server = new WebpackDevServer(serverOptions(config, { host, port }), compiler);
  await server.start();
  // v5 already closes watchers, sockets and the compiler on SIGINT/SIGTERM.
  if (process.env.CI !== 'true') process.stdin.once('end', () => process.emit('SIGTERM'));
  cra('react-dev-utils/openBrowser')(urls.localUrlForBrowser);
}

if (require.main === module) {
  start().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { serverOptions };
