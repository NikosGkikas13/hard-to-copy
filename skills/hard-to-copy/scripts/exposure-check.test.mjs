// Run: node --test exposure-check.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./exposure-check.mjs', import.meta.url));
const run = (dir) => {
  const r = spawnSync(process.execPath, [SCRIPT, dir, '--json'], { encoding: 'utf8' });
  return { code: r.status, ...JSON.parse(r.stdout) };
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
// Fake credentials are assembled at runtime so this file never contains a real-looking key.
const fakeJwt = (role) => `${b64({ alg: 'HS256' })}.${b64({ role, iss: 'supabase' })}.${'s'.repeat(20)}`;

test('flags leaks in a leaky build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'leaky-'));
  try {
    writeFileSync(join(dir, 'app.js'), [
      `const k="sk-ant-${'a'.repeat(40)}";`,
      `const p="You are a contract risk analyst. Score each clause from 1 to 10 and explain the worst one.";`,
      `fetch("https://staging-api.example.com/v1/quote");`,
      `const s="${fakeJwt('service_role')}";`,
      `const sb="sb_secret_${'d'.repeat(30)}";`,
      `const rc="sk_${'e1'.repeat(16)}";`,
      `//# sourceMappingURL=app.js.map`,
    ].join('\n'));
    writeFileSync(join(dir, 'app.js.map'), '{"version":3}');
    const r = run(dir);
    const has = (rule, sev) => r.findings.some((f) => f.rule === rule && f.sev === sev);
    assert.equal(r.code, 1);
    assert.ok(has('secret', 'high'), 'anthropic key');
    assert.ok(r.findings.some((f) => f.label.startsWith('Supabase service_role')), 'service role jwt');
    assert.ok(r.findings.some((f) => f.label === 'Supabase secret key'), 'sb_secret key');
    assert.ok(r.findings.some((f) => f.label.startsWith('Secret API key (sk_')), 'sk_ key');
    assert.ok(has('llm-prompt', 'high'), 'prompt');
    assert.ok(has('source-map', 'high'), 'map file');
    assert.ok(has('internal-url', 'medium'), 'staging url');
    assert.ok(!JSON.stringify(r.findings).includes('a'.repeat(40)), 'secrets are masked');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('stays quiet on a clean build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clean-'));
  try {
    writeFileSync(join(dir, 'app.js'), [
      `const pk="pk_live_${'b'.repeat(24)}";`, // publishable Stripe key is meant to be public
      `const anon="${fakeJwt('anon')}";`, // Supabase anon key is meant to be public
      `const docs="https://developer.mozilla.org/en-US/";`,
      `const api="https://api.example.com/v1";`,
    ].join('\n'));
    const r = run(dir);
    assert.equal(r.code, 0);
    assert.deepEqual(r.findings, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Next.js: scans only .next/static, not server code', () => {
  const dir = mkdtempSync(join(tmpdir(), 'next-'));
  try {
    mkdirSync(join(dir, '.next', 'static', 'chunks'), { recursive: true });
    mkdirSync(join(dir, '.next', 'server'), { recursive: true });
    writeFileSync(join(dir, '.next', 'server', 'route.js'), `const k="sk-ant-${'c'.repeat(40)}";`);
    writeFileSync(join(dir, '.next', 'static', 'chunks', 'page.js'), 'console.log(1);');
    let r = run(dir);
    assert.equal(r.code, 0, 'server-side key is not a client leak');
    assert.equal(r.scanned, 1);
    // prerendered pages ARE served, so a prompt serialized into one is a leak
    mkdirSync(join(dir, '.next', 'server', 'app'), { recursive: true });
    writeFileSync(join(dir, '.next', 'server', 'app', 'pricing.rsc'), `{"system":"You are a pricing assistant. Partner domains acme.com and globex.com get fifteen percent off."}`);
    r = run(dir);
    assert.equal(r.code, 1);
    assert.ok(r.findings.some((f) => f.file.endsWith('pricing.rsc') && f.rule === 'llm-prompt'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
