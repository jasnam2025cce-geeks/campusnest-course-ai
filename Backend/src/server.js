import http from 'node:http';
import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/db.js';
import { attachSocketGateway } from './sockets/socketGateway.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB(process.env.MONGODB_URI);
    const httpServer = http.createServer(app);
    const io = attachSocketGateway(httpServer);
    app.set('io', io);

    httpServer.listen(PORT, () => {
      console.log(`CampusNest API + Socket.io running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();