'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {createRequire}=require('node:module');
const app=createRequire(path.resolve('package.json'));
const cra=createRequire(app.resolve('react-scripts/package.json'));
const configPath=cra.resolve('./config/webpackDevServer.config.js');
const original=cra(configPath);
const paths=cra('./config/paths');
const modules=createRequire(configPath);
assert.equal(app('react-scripts/package.json').version,'5.0.1');
assert.equal(cra('webpack-dev-server/package.json').version,'5.2.6');
assert.equal(process.env.HOST,'127.0.0.1');
assert.notEqual(process.env.DANGEROUSLY_DISABLE_HOST_CHECK,'true');
assert.ok(!fs.existsSync(paths.proxySetup),'custom proxy requires separate review');
require.cache[configPath].exports=function(proxy,allowedHost){
 assert.ok(!proxy||(Array.isArray(proxy)&&proxy.length===0),'configured proxy requires separate migration');
 const cfg=original(proxy,allowedHost);
 assert.equal(typeof cfg.onBeforeSetupMiddleware,'function');assert.equal(typeof cfg.onAfterSetupMiddleware,'function');
 assert.ok(!cfg.https,'HTTPS setup requires separate migration');
 const {onBeforeSetupMiddleware,onAfterSetupMiddleware,https,headers,proxy:legacyProxy,...rest}=cfg;
 // Preserve original early/late middleware ordering, use the v5 supported interface.
 return {...rest,host:'127.0.0.1',allowedHosts:['localhost','127.0.0.1'],server:'http',
  devMiddleware:{...cfg.devMiddleware,publicPath:paths.publicUrlOrPath},
  setupMiddlewares(middlewares,devServer){
   assert.ok(devServer&&devServer.app);
   middlewares.unshift({name:'movo-cra-source-map',middleware:modules('react-dev-utils/evalSourceMapMiddleware')(devServer)});
   middlewares.push({name:'movo-cra-redirect',middleware:modules('react-dev-utils/redirectServedPathMiddleware')(paths.publicUrlOrPath)});
   middlewares.push({name:'movo-cra-reset-service-worker',middleware:modules('react-dev-utils/noopServiceWorkerMiddleware')(paths.publicUrlOrPath)});
   return middlewares;
  }};
};
cra('./scripts/start.js');
