import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildState } from './server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const state = buildState();
const outPath = path.join(__dirname, 'state.json');
fs.writeFileSync(outPath, JSON.stringify(state, null, 2), 'utf8');
console.log(`Snapshot written to ${outPath} (roles=${state.roles.length}, tasks=${state.tasks.length}, queued=${state.taskStats.queued})`);
