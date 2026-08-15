/**
 * server.js — starts the HTTP server AND attaches Socket.io to it for
 * real-time board updates + notifications (bonus requirement).
 */
require('dotenv').config();
const http = require('http');
const createApp = require('./app');
const { initSocket } = require('./utils/socketManager');

const PORT = process.env.PORT || 5003;
const app = createApp();
const server = http.createServer(app);

initSocket(server);

server.listen(PORT, () => {
  console.log(`📋 Project Management API listening on http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health`);
  console.log(`   Socket.io real-time updates enabled on the same port.`);
});
