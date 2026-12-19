const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = __dirname;
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('all local page assets and links exist, and pages have no dead placeholders', () => {
  for (const page of ['index.html', 'how-it-works.html', 'status.html']) {
    const html = read(page);
    assert.match(html, /<title>[^<]+Blockline<\/title>/);
    assert.match(html, /class="mark" aria-hidden="true">B<\/span>Blockline/);
    assert.doesNotMatch(html, /example\.invalid/);
    assert.match(html, /id="main"/);
    for (const match of html.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g)) {
      const target = match[1].split('#')[0];
      if (!target || /^[a-z]+:/i.test(target)) continue;
      assert.ok(fs.existsSync(path.join(root, target)), page + ': ' + target);
    }
  }
});

function simulate(email) {
  const handlers = {};
  const elements = {};
  for (const id of ['pilot-form', 'pilot-note', 'pilot-result', 'pilot-draft', 'pilot-message', 'pilot-submit', 'pilot-copy']) {
    elements[id] = { hidden: true, disabled: true, textContent: '', value: '', focus() {}, select() {},
      reportValidity: () => true, addEventListener: (event, callback) => handlers[id + ':' + event] = callback };
  }
  const window = { BLOCKLINE_PILOT_EMAIL: email, location: { href: '' } };
  const data = new Map([['company', 'Demo Trees'], ['role', 'Crew boss'], ['email', 'crew@example.com'], ['workflow', 'paper maps']]);
  vm.runInNewContext(read('site.js'), {
    window, document: { getElementById: id => elements[id] },
    FormData: class { get(key) { return data.get(key); } }
  });
  let prevented = false;
  handlers['pilot-form:submit']({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(elements['pilot-submit'].disabled, false);
  assert.match(elements['pilot-draft'].value, /Demo Trees/);
  assert.match(elements['pilot-draft'].value, /Hello Blockline,/);
  return { window, elements };
}

test('unconfigured inquiry form creates only a local draft', () => {
  const { window, elements } = simulate('');
  assert.equal(window.location.href, '');
  assert.match(elements['pilot-message'].textContent, /not configured/);
  assert.match(read('index.html'), /id="pilot-submit"\s+disabled/);
});

test('configured inbox opens an email draft without claiming it was sent', () => {
  const { window, elements } = simulate('pilot@example.com');
  assert.match(window.location.href, /^mailto:pilot@example\.com\?/);
  assert.match(elements['pilot-message'].textContent, /No inquiry has been sent yet/);
});
