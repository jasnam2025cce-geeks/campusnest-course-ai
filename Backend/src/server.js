import 'dotenv/config';
import dns from 'node:dns';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import connectDB from './config/db.js';
import { initSocketServer } from './sockets/socketGateway.js';

function configureOptionalDnsServers() {
  const customServers = process.env.DNS_SERVERS
    ? process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  if (customServers.length > 0) {
    dns.setServers(customServers);
  } else if (process.env.ENABLE_PUBLIC_DNS_FALLBACK === 'true') {
    dns.setServers(['1.1.1.1', '8.8.8.8']);
  }
}

configureOptionalDnsServers();

const PORT = process.env.PORT || 5000;

export async function startServer() {
  await connectDB();
  const server = http.createServer(app);
  const io = initSocketServer(server);
  app.set('io', io);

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