import 'dotenv/config';
import dns from 'node:dns';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import connectDB from './config/db.js';
import { initSocketServer } from './sockets/socketGateway.js';

dns.setServers(['1.1.1.1', '8.8.8.8']);

const PORT = process.env.PORT || 5000;

export async function startServer() {
  await connectDB();
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(PORT, () => {
    console.log(`CampusNest API + Socket.io running on http://localhost:${PORT}`);
  });

  return server;
}

const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);
if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
}