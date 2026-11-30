// Server entry point: Express serves the built client, and Socket.IO shares the same HTTP server.
import { createServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { db } from './db/client';
import { createRealtimeServer } from './realtime';

const PORT = Number(process.env.PORT ?? 3000);
// Resolved from the project root so it works both from source (tsx) and from the bundle.
const publicDir = path.resolve('build/public');

const app = express();
app.use(express.static(publicDir));

const httpServer = createServer(app);
createRealtimeServer(httpServer, db);

httpServer.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT} (Socket.IO attached)`);
});
