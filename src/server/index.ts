// Server entry point. Placeholder only: serves the built client so the
// toolchain can be verified end to end. HTTP routes, the Socket.IO server,
// presence tracking and database access will live in the sibling folders.
import path from 'node:path';
import express from 'express';

const PORT = Number(process.env.PORT ?? 3000);
// Resolved from the project root so it works both from source (tsx) and from the bundle.
const publicDir = path.resolve('build/public');

const app = express();
app.use(express.static(publicDir));

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
