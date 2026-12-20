// A pull request's before and after screenshots live on their own branch, so main holds no images:
//   claude/<name>-<6 hex>        the pull request
//   claude/<name>-shots-<6 hex>  its screenshots
// This deletes the screenshot branch 30 days after the pull request closed. Run weekly by .github/workflows/shot-branches.yml.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KEEP_DAYS = 30;
const SHOTS = /^(claude\/.+)-shots-([0-9a-f]{6})$/;

export function prBranch(branch) {
  const m = SHOTS.exec(branch);
  return m ? `${m[1]}-${m[2]}` : null;
}

// `prs` is every pull request of the twin branch. No pull request, or one still open, keeps the screenshots.
export function isStale(prs, now = Date.now()) {
  if (!prs.length || prs.some((p) => !p.closedAt || p.state === 'OPEN')) return false;
  return prs.every((p) => now - Date.parse(p.closedAt) > KEEP_DAYS * 86_400_000);
}

export function clean(gh, repo, now = Date.now()) {
  const refs = gh(['api', '--paginate', `repos/${repo}/git/matching-refs/heads/claude/`, '-q', '.[].ref']);
  const deleted = [];
  for (const branch of refs.split('\n').filter(Boolean).map((r) => r.replace('refs/heads/', ''))) {
    const twin = prBranch(branch);
    if (!twin) continue;
    const prs = JSON.parse(gh(['pr', 'list', '-R', repo, '--head', twin, '--state', 'all', '--json', 'state,closedAt']));
    if (!isStale(prs, now)) continue;
    gh(['api', '-X', 'DELETE', `repos/${repo}/git/refs/heads/${branch}`]);
    deleted.push(branch);
  }
  return deleted;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // A full path, so nothing earlier on PATH can stand in for gh while it holds a write token. This is the runners' path.
  const gh = (args) => execFileSync(process.env.GH_BIN || '/usr/bin/gh', args, { encoding: 'utf8' });
  const deleted = clean(gh, process.env.GH_REPO || 'flisk-sh/chat');
  console.log(deleted.length ? `Deleted: ${deleted.join(', ')}` : 'No screenshot branch is old enough.');
}
