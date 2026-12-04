import http from 'http';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');
const teamDir = path.join(repoRoot, 'team');
const PORT = Number(process.env.PM_MONITOR_PORT || 5065);

function safeRead(filePath, maxBytes = 120000) {
  try {
    if (!fs.existsSync(filePath)) return '';
    const content = fs.readFileSync(filePath, 'utf8');
    return content.length > maxBytes ? content.slice(0, maxBytes) + '\n\n... (truncated)' : content;
  } catch {
    return '';
  }
}

function getFileMeta(relPath) {
  const full = path.join(repoRoot, relPath);
  try {
    const st = fs.statSync(full);
    return {
      path: relPath.replace(/\\/g, '/'),
      size: st.size,
      mtime: st.mtime.toISOString(),
      mtimeMs: st.mtimeMs
    };
  } catch {
    return null;
  }
}

function parseTaskStatus(relPath) {
  const txt = safeRead(path.join(repoRoot, relPath), 8000);
  const m = txt.match(/\*\*Status:\*\*\s*`?([^`\r\n]+)`?/i);
  const titleMatch = txt.match(/^#\s+(.+)$/m);
  return {
    file: relPath,
    title: titleMatch ? titleMatch[1].trim() : relPath,
    status: m ? m[1].trim() : 'IDLE'
  };
}

function getRecentFiles(dirRel, limit = 60) {
  const results = [];
  const skip = new Set(['node_modules', '.git', 'public', '.dart_tool', 'logs', '.vercel']);
  function walk(absDir, relPrefix) {
    let entries;
    try { entries = fs.readdirSync(absDir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (skip.has(e.name)) continue;
      const abs = path.join(absDir, e.name);
      const rel = relPrefix ? `${relPrefix}/${e.name}` : e.name;
      if (e.isDirectory()) {
        walk(abs, rel);
      } else {
        try {
          const st = fs.statSync(abs);
          results.push({ path: rel, size: st.size, mtime: st.mtime.toISOString(), mtimeMs: st.mtimeMs });
        } catch {}
      }
    }
  }
  walk(path.join(repoRoot, dirRel), dirRel);
  return results.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, limit);
}

function getGitInfo() {
  try {
    const branch = execSync('git branch --show-current', { cwd: repoRoot, encoding: 'utf8' }).trim();
    const commitsRaw = execSync('git log -n 10 --pretty=format:"%h|%cr|%s"', { cwd: repoRoot, encoding: 'utf8' });
    const commits = commitsRaw.split(/\r?\n/).filter(Boolean).map(line => {
      const [hash, when, ...msg] = line.split('|');
      return { hash, when, message: msg.join('|') };
    });
    const dirtyRaw = execSync('git status --short', { cwd: repoRoot, encoding: 'utf8' });
    const dirtyCount = dirtyRaw.split(/\r?\n/).filter(Boolean).length;
    return { branch, commits, dirtyCount };
  } catch {
    return { branch: 'unknown', commits: [], dirtyCount: 0 };
  }
}

function inferRoleIdFromOwner(ownerStr) {
  const s = (ownerStr || '').toLowerCase();
  if (s.includes('omar') || s.includes('dev')) return 'dev';
  if (s.includes('karim') || s.includes('po') || s.includes('product')) return 'po';
  if (s.includes('salma') || s.includes('ba') || s.includes('analyst')) return 'ba';
  if (s.includes('youssef') || s.includes('ui') || s.includes('ux')) return 'uiux';
  if (s.includes('tarek') || s.includes('sa') || s.includes('arch')) return 'sa';
  if (s.includes('hana') || s.includes('qa') || s.includes('test')) return 'qa';
  if (s.includes('rami') || s.includes('sec')) return 'sec';
  if (s.includes('ziad') || s.includes('devops') || s.includes('ops')) return 'devops';
  return 'pm';
}

function parseBoard(md) {
  const done = [];
  const queue = [];
  const lines = md.split(/\r?\n/);
  for (const line of lines) {
    const doneMatch = line.match(/^- \[x\]\s+\*\*(.+?)\*\*:?\s*(.*)$/i);
    if (doneMatch) {
      const title = doneMatch[1].replace(/:$/, '').trim();
      const detail = doneMatch[2].trim();
      done.push({
        id: title.split(' ')[0].replace(/[^A-Za-z0-9-]/g, '') || 'DONE',
        title,
        detail,
        owner: inferOwnerLabelFromTitle(title),
        roleId: inferRoleIdFromOwner(title),
        priority: 'Delivered',
        status: 'Done'
      });
    }
    const rowMatch = line.match(/^\|\s*\*?\*?([^|*]+?)\*?\*?\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$/);
    if (rowMatch) {
      const id = rowMatch[1].trim();
      if (id.toLowerCase() === 'id' || /^:?-+:?$/.test(id)) continue;
      const scope = rowMatch[2].trim().replace(/`/g, '');
      const item = rowMatch[3].trim();
      const owner = rowMatch[4].trim();
      const priority = rowMatch[5].trim();
      const status = rowMatch[6].trim();
      queue.push({
        id,
        scope,
        title: `${id}: ${scope}`,
        detail: item,
        owner,
        roleId: inferRoleIdFromOwner(owner),
        priority,
        status
      });
    }
  }
  return { done, queue };
}

function inferOwnerLabelFromTitle(title) {
  const s = title.toLowerCase();
  if (s.includes('qa') || s.includes('test')) return 'Hana (QA)';
  if (s.includes('po')) return 'Karim (PO)';
  if (s.includes('sa') || s.includes('p3')) return 'Tarek (SA) / Omar (Dev)';
  if (s.includes('ba') || s.includes('user guide')) return 'Salma (BA)';
  if (s.includes('p4') || s.includes('p5') || s.includes('ui')) return 'Youssef (UI/UX) / Omar (Dev)';
  if (s.includes('devops') || s.includes('ops')) return 'Ziad (DevOps)';
  if (s.includes('pm')) return 'Nadia (PM)';
  return 'Full Team (Omar, Hana, Salma)';
}

function computePresence(roleDef, allRecentFiles) {
  const now = Date.now();
  const matching = allRecentFiles.filter(f =>
    roleDef.watchPrefixes.some(p => f.path.toLowerCase().startsWith(p.toLowerCase()))
  );
  const latestFile = matching[0] || getFileMeta(roleDef.artifact);
  const ageMs = latestFile ? Math.max(0, now - latestFile.mtimeMs) : Number.MAX_SAFE_INTEGER;
  const taskStatus = (roleDef.task?.status || '').toUpperCase();

  let presence = 'idle';
  let activityText = 'Available at desk — ready for next sprint task';

  if (taskStatus.includes('PENDING') || taskStatus.includes('PROGRESS') || ageMs <= 3 * 60 * 1000) {
    presence = 'working';
    activityText = latestFile
      ? `Actively working on ${path.basename(latestFile.path)}`
      : `Working on ${roleDef.room} tasks`;
  } else if (ageMs <= 20 * 60 * 1000) {
    presence = 'recent';
    activityText = latestFile
      ? `Just updated ${path.basename(latestFile.path)}`
      : 'Wrapping up recent deliverables';
  } else {
    presence = 'idle';
    activityText = latestFile
      ? `Coffee / Idle • Last touched ${path.basename(latestFile.path)}`
      : 'At coffee lounge — standing by';
  }

  return { presence, activityText, latestFile, ageSeconds: Math.floor(ageMs / 1000) };
}

export function buildState() {
  const allRecentFiles = getRecentFiles('', 80);

  const roleDefs = [
    { id: 'pm', name: 'Nadia', role: 'Project Manager', room: 'Command Hub', agent: 'Main Orchestrator', shirt: '#06b6d4', hair: '#1e293b', skin: '#f1c27d', artifact: 'team/BOARD.md', watchPrefixes: ['team/BOARD.md', 'team/README.md', 'team/monitor/'], task: null },
    { id: 'po', name: 'Karim', role: 'Product Owner', room: 'Strategy Room', agent: 'po-agent', shirt: '#8b5cf6', hair: '#0f172a', skin: '#e0ac69', artifact: 'team/01-product-owner/VISION_AND_ROADMAP.md', watchPrefixes: ['team/01-product-owner/'], task: parseTaskStatus('team/TASKS/product-owner.md') },
    { id: 'ba', name: 'Salma', role: 'Business Analyst', room: 'Docs & Stories Studio', agent: 'ba-agent', shirt: '#ec4899', hair: '#271c19', skin: '#f1c27d', artifact: 'docs/USER_GUIDE.md', watchPrefixes: ['team/02-ba/', 'docs/USER_GUIDE', 'docs/BRD.md'], task: parseTaskStatus('team/TASKS/ba.md') },
    { id: 'uiux', name: 'Youssef', role: 'UI/UX Designer', room: 'Design Studio', agent: 'uiux-agent', shirt: '#f59e0b', hair: '#1f2937', skin: '#e0ac69', artifact: 'team/03-ui-ux/DESIGN_NOTES.md', watchPrefixes: ['team/03-ui-ux/', 'frontend/lib/theme/'], task: parseTaskStatus('team/TASKS/ui-ux.md') },
    { id: 'sa', name: 'Tarek', role: 'Solution Architect', room: 'Architecture Room', agent: 'sa-agent', shirt: '#3b82f6', hair: '#334155', skin: '#c68642', artifact: 'team/04-tech-lead/ARCHITECTURE_DECISIONS.md', watchPrefixes: ['team/04-tech-lead/', 'docs/SAD.md'], task: null },
    { id: 'dev', name: 'Omar', role: 'Lead Developer', room: 'Engineering Pod', agent: 'dev-agent', shirt: '#10b981', hair: '#0f172a', skin: '#e0ac69', artifact: 'team/05-developers/DEV_LOG.md', watchPrefixes: ['api/', 'frontend/lib/', 'team/05-developers/', 'scripts/'], task: parseTaskStatus('team/TASKS/developers.md') },
    { id: 'qa', name: 'Hana', role: 'QA Tester', room: 'Quality Lab', agent: 'qa-tester', shirt: '#14b8a6', hair: '#3b2417', skin: '#f1c27d', artifact: 'team/06-qa/TEST_PLAN.md', watchPrefixes: ['team/06-qa/', 'QA_REPORT.md', 'scripts/test_'], task: parseTaskStatus('team/TASKS/qa-tester.md') },
    { id: 'sec', name: 'Rami', role: 'Security / AppSec', room: 'SecOps Desk', agent: 'security-agent', shirt: '#ef4444', hair: '#111827', skin: '#c68642', artifact: 'QA_REPORT.md', watchPrefixes: ['api/middleware/', 'api/utils/security.js', 'QA_REPORT.md'], task: null },
    { id: 'devops', name: 'Ziad', role: 'DevOps / Release', room: 'Cloud & CI Bay', agent: 'devops-agent', shirt: '#6366f1', hair: '#1e293b', skin: '#e0ac69', artifact: 'team/07-devops/RELEASE_CHECKLIST.md', watchPrefixes: ['team/07-devops/', '.github/', 'vercel.json', 'server.js'], task: null }
  ];

  const roles = roleDefs.map(r => {
    const p = computePresence(r, allRecentFiles);
    return {
      ...r,
      presence: p.presence,
      activityText: p.activityText,
      latestFile: p.latestFile,
      ageSeconds: p.ageSeconds,
      meta: getFileMeta(r.artifact)
    };
  });

  const boardMd = safeRead(path.join(teamDir, 'BOARD.md'));
  const board = parseBoard(boardMd);
  const git = getGitInfo();

  // Build unified Task List (In Progress from active roles + Upcoming Queue + Done)
  const activeTasks = roles
    .filter(r => r.presence === 'working')
    .map(r => ({
      id: `LIVE-${r.id.toUpperCase()}`,
      scope: r.room,
      title: `${r.name} — Live Desk Activity`,
      detail: r.activityText,
      owner: `${r.name} (${r.role})`,
      roleId: r.id,
      priority: 'Active',
      status: 'In Progress'
    }));

  const tasks = [
    ...activeTasks,
    ...board.queue,
    ...board.done.slice().reverse()
  ];

  return {
    generatedAt: new Date().toISOString(),
    officeStats: {
      total: roles.length,
      working: roles.filter(r => r.presence === 'working').length,
      recent: roles.filter(r => r.presence === 'recent').length,
      idle: roles.filter(r => r.presence === 'idle').length
    },
    taskStats: {
      inProgress: activeTasks.length,
      queued: board.queue.length,
      done: board.done.length
    },
    roles,
    tasks,
    board,
    recentFiles: allRecentFiles.slice(0, 18),
    git
  };
}

function requestHandler(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === '/api/state' || url.pathname === '/state.json') {
    const hasLocalRepo = fs.existsSync(path.join(teamDir, 'BOARD.md'));
    const body = hasLocalRepo
      ? JSON.stringify(buildState())
      : (safeRead(path.join(__dirname, 'state.json'), 250000) || JSON.stringify(buildState()));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
    return;
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    const html = safeRead(path.join(__dirname, 'index.html'), 250000);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
}

export default requestHandler;

if (process.argv[1] === __filename) {
  const server = http.createServer(requestHandler);
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`PM Virtual Office running at http://localhost:${PORT}`);
  });
}
