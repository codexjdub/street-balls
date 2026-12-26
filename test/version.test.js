// The version on the menu has to be the version of the files the browser runs.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const page = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');

test('the menu, the pause screen and every game file carry the same version', () => {
  const shown = [...page.matchAll(/class="ver">Version (\d+)</g)].map(m => m[1]), files = [...page.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1]);
  assert.equal(shown.length, 2); assert.equal(new Set(shown).size, 1); assert.ok(files.length > 10);
  files.push(page.match(/assets\/models\/[^`]+/)[0]);
  for (const f of files) assert.ok(f.endsWith(`?v=${shown[0]}`), `${f} is not version ${shown[0]}`);
});
