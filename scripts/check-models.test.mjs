import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flagged, deprecationSections } from './check-models.mjs';

const md = `# Changelog\n\n## 2026-05-08\n\n**Planned model deprecations**\n- \`@cf/old/model\`\n\n## 2026-04-01\n\nNew model \`@cf/new/model\` added.\n`;

test('only deprecation sections count', () => {
  assert.equal(deprecationSections(md).length, 1);
});
test('flags a used model named in a deprecation notice', () => {
  assert.deepEqual(flagged(['@cf/old/model'], md), [{ id: '@cf/old/model', date: '2026-05-08' }]);
});
test('ignores a model that is only added', () => {
  assert.deepEqual(flagged(['@cf/new/model'], md), []);
});
test('a model the notice recommends or moves to is not going away', () => {
  const notice = `## 2026-05-08

**Planned model deprecations**
- We recommend migrating to newer models such as [\`@cf/google/gemma-4-26b-a4b-it\`](/workers-ai/models/gemma-4-26b-a4b-it/) for an efficient open model.
- On May 30, 2026, requests to [\`@cf/moonshotai/kimi-k2.5\`](/x/) will be automatically aliased to [\`@cf/moonshotai/kimi-k2.6\`](/y/).
- On May 30, 2026, the following models will be deprecated:
    - \`@cf/moonshotai/kimi-k2.5\` --> \`@cf/moonshotai/kimi-k2.6\`
    - \`@cf/meta/llama-3.1-8b-instruct-awq\`
    - @cf/openchat/openchat-3.5-0106
`;
  const used = ['@cf/google/gemma-4-26b-a4b-it', '@cf/moonshotai/kimi-k2.6', '@cf/meta/llama-3.1-8b-instruct', '@cf/moonshotai/kimi-k2.5', '@cf/meta/llama-3.1-8b-instruct-awq', '@cf/openchat/openchat-3.5-0106'];
  assert.deepEqual(flagged(used, notice).map((b) => b.id), used.slice(3));
});
