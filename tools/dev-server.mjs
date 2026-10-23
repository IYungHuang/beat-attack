import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticHandler } from '../server/static.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8000;

const server = http.createServer(createStaticHandler(root));

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[BEAT-ATTACK] Dev server running at http://localhost:${PORT}/`);
});
