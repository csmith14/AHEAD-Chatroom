// Server entry point. Placeholder only: serves the built client so the
// toolchain can be verified end to end. HTTP routes, the WebSocket hub,
// presence tracking and Postgres access will live in the sibling folders.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const PORT = Number(process.env.PORT ?? 3000);
// The bundle runs from build/server, so the client assets are at ../public.
const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

const app = express();
app.use(express.static(publicDir));

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
