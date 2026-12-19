const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const read = name => fs.readFileSync(path.join(root,name),'utf8');
test('all local page assets and links exist, and pages have no dead placeholders', () => {
  for (const page of ['index.html','how-it-works.html','status.html']) {
    const html = read(page);
    assert.match(html, /<title>[^<]+Flagline<\/title>/);
    assert.doesNotMatch(html, /example\.invalid/);
    assert.match(html, /id="main"/);
    for (const match of html.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g)) {
      const target = match[1].split('#')[0];
      if (!target || /^[a-z]+:/i.test(target)) continue;
      assert.ok(fs.existsSync(path.join(root,target)), page + ': ' + target);
    }
  }
});
test('pilot form is local by default, and never claims a sent inquiry', () => {
  assert.match(read('pilot-config.js'), /FLAGLINE_PILOT_EMAIL = ''/);
  assert.match(read('index.html'), /does not transmit or store your details/);
  assert.match(read('site.js'), /event\.preventDefault\(\)/);
  assert.match(read('site.js'), /Nothing has been sent/);
});
