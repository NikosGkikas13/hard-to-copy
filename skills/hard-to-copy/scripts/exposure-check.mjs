#!/usr/bin/env node
// Scans a BUILT app (what users receive) for things an outsider can read:
// secrets, LLM prompts, source maps, internal URLs, readable mobile bundles.
// Usage: node exposure-check.mjs <build dir | .apk | .aab | .ipa | .zip> [--json]
// Exit code: 1 if any HIGH finding, else 0.
import { readdirSync, statSync, readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, extname, relative, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const SKIP_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.woff', '.woff2',
  '.ttf', '.otf', '.eot', '.mp3', '.mp4', '.wav', '.ogg', '.webm', '.mov', '.pdf']);
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_PER_RULE_PER_FILE = 5;
const HERMES_MAGIC = Buffer.from([0xc6, 0x1f, 0xbc, 0x03, 0xc1, 0x03, 0x19, 0x1f]);

const mask = (s) => s.slice(0, 8) + '***';
const snip = (s) => (s.length > 90 ? s.slice(0, 90) + '…' : s);

// Each rule: id, severity, label, regex, and how to show the match (secrets are masked).
const RULES = [
  { id: 'secret', sev: 'high', label: 'Anthropic API key', re: /sk-ant-[A-Za-z0-9_-]{20,}/g, show: mask },
  { id: 'secret', sev: 'high', label: 'OpenAI API key', re: /\bsk-(?!ant-)(?:proj-)?[A-Za-z0-9_-]{32,}/g, show: mask },
  { id: 'secret', sev: 'high', label: 'Stripe secret/restricted key', re: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}/g, show: mask },
  { id: 'secret', sev: 'high', label: 'Supabase secret key', re: /\bsb_secret_[A-Za-z0-9_-]{20,}/g, show: mask },
  { id: 'secret', sev: 'high', label: 'Secret API key (sk_…: RevenueCat, Stripe test and others)', re: /\bsk_(?!live_)(?=[A-Za-z_]*\d)[A-Za-z0-9_]{24,}/g, show: mask },
  { id: 'secret', sev: 'high', label: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/g, show: mask },
  { id: 'secret', sev: 'high', label: 'GitHub token', re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g, show: mask },
  { id: 'secret', sev: 'high', label: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g, show: mask },
  { id: 'secret', sev: 'high', label: 'Private key', re: /-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/g, show: (s) => s },
  { id: 'secret', sev: 'medium', label: 'Google API key (fine for a restricted Firebase key; a leak if Gemini/Maps unrestricted)', re: /\bAIza[0-9A-Za-z_-]{35}\b/g, show: mask },
  { id: 'secret', sev: 'medium', label: 'Named secret with a literal value', re: /\b[A-Z0-9_]*(?:SECRET|PRIVATE_KEY|SERVICE_ROLE|PASSWORD|API_KEY)[A-Z0-9_]*["']?\s*[:=]\s*["'][^"'\s]{8,}["']/g, show: (s) => mask(s) },
  { id: 'llm-prompt', sev: 'high', label: 'LLM prompt text shipped to the client', re: /["'`](?:You are (?:a|an|the) |Act as (?:a|an) )[^"'`]{60,}/g, show: snip },
  { id: 'llm-prompt', sev: 'medium', label: 'System message built on the client', re: /role\s*:\s*["']system["']\s*,\s*content\s*:/g, show: snip },
  { id: 'source-map', sev: 'high', label: 'Inline source map (embeds original source)', re: /sourceMappingURL=data:application\/json[^\s"']{0,40}/g, show: snip },
  { id: 'internal-url', sev: 'medium', label: 'Internal / non-production URL',
    re: /https?:\/\/(?:localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|(?:[a-z0-9-]+\.)*(?:staging|stage|internal|intranet|admin|dev|qa|preprod|uat)(?:[.-][a-z0-9-]+)*\.[a-z]{2,})(?::\d+)?[^\s"'`)<>\\]*/gi, show: snip },
];

const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;

function walk(dir, keep = () => true, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, keep, out);
    else if (st.size <= MAX_BYTES && !SKIP_EXT.has(extname(name).toLowerCase()) && keep(name)) out.push(p);
  }
  return out;
}

const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;

function scanFile(path, root) {
  const rel = relative(root, path);
  const buf = readFileSync(path);
  const text = buf.toString('latin1'); // latin1 keeps byte offsets and also reads strings inside .dex/.so
  const found = [];
  const add = (f) => found.push({ file: rel, ...f });

  if (path.endsWith('.map')) add({ rule: 'source-map', sev: 'high', label: 'Source map file (original source is recoverable)', line: 1, match: basename(path) });

  const name = basename(path);
  if (/\.(bundle|jsbundle|hbc)$/.test(name)) {
    const hermes = buf.subarray(0, 8).equals(HERMES_MAGIC);
    add({ rule: 'mobile-bundle', sev: 'info', line: 1, match: name,
      label: hermes ? 'Hermes bytecode bundle: public decompilers recover readable logic' : 'Plain JavaScript bundle: fully readable' });
  }
  if (name === 'libapp.so') add({ rule: 'mobile-bundle', sev: 'info', line: 1, match: name, label: 'Flutter AOT snapshot: harder to read, still reversible' });

  for (const r of RULES) {
    let n = 0;
    for (const m of text.matchAll(r.re)) {
      if (++n > MAX_PER_RULE_PER_FILE) break;
      add({ rule: r.id, sev: r.sev, label: r.label, line: lineOf(text, m.index), match: r.show(m[0]) });
    }
  }

  for (const m of text.matchAll(JWT_RE)) {
    try {
      const payload = JSON.parse(Buffer.from(m[0].split('.')[1], 'base64url').toString('utf8'));
      if (payload.role === 'service_role') add({ rule: 'secret', sev: 'high', label: 'Supabase service_role JWT (bypasses all row-level security)', line: lineOf(text, m.index), match: mask(m[0]) });
    } catch { /* not a decodable JWT */ }
  }
  return found;
}

// Point at what actually ships to users, not server code.
// Next.js: client bundles in .next/static plus prerendered pages (served as-is) in .next/server/{app,pages}.
function resolveTargets(target) {
  const next = basename(target) === '.next' ? target : join(target, '.next');
  if (!existsSync(join(next, 'static'))) return { root: target, files: walk(target), notes: [] };
  const files = walk(join(next, 'static'));
  const served = { app: /\.(html|rsc|body)$/, pages: /\.(html|json)$/ };
  for (const [sub, re] of Object.entries(served)) {
    const d = join(next, 'server', sub);
    if (existsSync(d)) walk(d, (n) => re.test(n), files);
  }
  return { root: next, files, notes: ['Next.js build detected: scanning .next/static and prerendered pages; server code never reaches users. Dynamic pages exist only at runtime: curl them.'] };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const target = args.find((a) => !a.startsWith('--'));
  if (!target || !existsSync(target)) {
    console.error('Usage: node exposure-check.mjs <build dir | .apk | .aab | .ipa | .zip> [--json]');
    process.exit(2);
  }

  let tmp = null;
  let root = target;
  let files;
  const notes = [];
  if (statSync(target).isFile()) {
    if (!/\.(apk|aab|ipa|zip)$/i.test(target)) { console.error('Files must be .apk, .aab, .ipa or .zip'); process.exit(2); }
    tmp = mkdtempSync(join(tmpdir(), 'exposure-'));
    // shortcut: relies on the system `unzip` (macOS/Linux); on Windows extract the archive first and pass the folder.
    execFileSync('unzip', ['-qq', '-o', target, '-d', tmp]);
    root = tmp;
    files = walk(root);
    if (/\.ipa$/i.test(target)) notes.push('IPA: scan your own export, not an App Store download (those are encrypted).');
  } else {
    const r = resolveTargets(target);
    ({ root, files } = r);
    notes.push(...r.notes);
  }

  try {
    // Same value in many files (e.g. a page's .html and .rsc copies): report it once with a count.
    const byValue = new Map();
    for (const f of files.flatMap((file) => scanFile(file, root))) {
      const key = `${f.rule}|${f.label}|${f.match}`;
      if (byValue.has(key)) byValue.get(key).alsoIn++;
      else byValue.set(key, { ...f, alsoIn: 0 });
    }
    const findings = [...byValue.values()];
    const order = { high: 0, medium: 1, info: 2 };
    findings.sort((a, b) => order[a.sev] - order[b.sev] || a.file.localeCompare(b.file));

    if (json) {
      console.log(JSON.stringify({ scanned: files.length, notes, findings }, null, 2));
    } else {
      notes.forEach((n) => console.log(`note: ${n}`));
      console.log(`Scanned ${files.length} files.`);
      for (const f of findings) console.log(`${f.sev.toUpperCase().padEnd(6)} ${f.rule.padEnd(13)} ${f.file}:${f.line}  ${f.label}  ${JSON.stringify(f.match)}${f.alsoIn ? ` (+${f.alsoIn} more)` : ''}`);
      const count = (s) => findings.filter((f) => f.sev === s).length;
      console.log(`Summary: ${count('high')} high, ${count('medium')} medium, ${count('info')} info.`);
      if (!findings.length) console.log('Nothing obvious leaked. Logic in the bundle is still readable; this only checks for leaks.');
    }
    process.exitCode = findings.some((f) => f.sev === 'high') ? 1 : 0;
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

main();
