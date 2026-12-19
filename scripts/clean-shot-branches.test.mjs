import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean, prBranch } from './clean-shot-branches.mjs';

const now = Date.parse('2027-03-01T00:00:00Z');

test('only a screenshot branch with a hex suffix is matched', () => {
  assert.equal(prBranch('claude/chat-fix-menu-shots-3f9a1c'), 'claude/chat-fix-menu-3f9a1c');
  for (const other of ['claude/askflisk-build-shot-5e1a7c', 'claude/chat-testers-small-shots', 'claude/chat-fix-menu-3f9a1c', 'main']) assert.equal(prBranch(other), null);
});

test('screenshots go 30 days after their pull request closed, and not before', () => {
  const prs = {
    'claude/old-aaaaaa': [{ state: 'MERGED', closedAt: '2027-01-01T00:00:00Z' }],
    'claude/new-bbbbbb': [{ state: 'MERGED', closedAt: '2027-02-20T00:00:00Z' }],
    'claude/open-cccccc': [{ state: 'OPEN', closedAt: null }],
    'claude/nopr-dddddd': [],
  };
  const removed = [];
  const gh = (args) => {
    if (args.includes('--paginate')) return ['old-shots-aaaaaa', 'new-shots-bbbbbb', 'open-shots-cccccc', 'nopr-shots-dddddd', 'old-aaaaaa'].map((b) => 'refs/heads/claude/' + b).join('\n') + '\n';
    if (args[0] === 'pr') return JSON.stringify(prs[args[args.indexOf('--head') + 1]]);
    removed.push(args.at(-1));
    return '';
  };
  assert.deepEqual(clean(gh, 'o/r', now), ['claude/old-shots-aaaaaa']);
  assert.deepEqual(removed, ['repos/o/r/git/refs/heads/claude/old-shots-aaaaaa']);
});
