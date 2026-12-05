// Dev only: forward API, uploads and websocket traffic to the local TIMU server.
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function setup(app) {
  const target = process.env.TIMU_API_PROXY || 'http://localhost:4000';
  app.use(createProxyMiddleware(['/api', '/uploads', '/socket.io'], { target, ws: true, logLevel: 'warn' }));
};
