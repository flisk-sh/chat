import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import catalog from '../plugins/catalog.json';
import { SETUP_FREE_CONNECTORS } from '../web/src/connector-commands.js';

test('Settings draws only the connectors that work, from the Plugins catalog', () => {
  const connectors = catalog.plugins.filter((entry) => entry.group === 'Connectors');
  expect(SETUP_FREE_CONNECTORS).toEqual(connectors.filter((entry) => entry.status === 'ready' && !['github', 'linear'].includes(entry.id)));
  const settings = readFileSync(new URL('../web/src/Settings.jsx', import.meta.url), 'utf8');
  expect(settings).toContain('SETUP_FREE_CONNECTORS.map');
  expect(settings).not.toMatch(/coming soon/i); // docs/adr/0026
  expect(settings).toContain('connector.voice.map');
});
