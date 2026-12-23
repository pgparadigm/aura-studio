// The network rule, read from the code itself (docs/NETWORK-RULE.md): where Aura can reach the network, which addresses it names, and
// that nothing in it can write into a folder of his. Run: node qa/desk/network.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../..'), walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const files = ['index.html', ...walk('rc')].filter(f => /\.(js|html|css|webmanifest)$/.test(f)), text = Object.fromEntries(files.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));
const sites = re => files.flatMap(f => [...text[f].matchAll(re)].map(m => ({ f, at: m.index, found: m[0] })));
// The nearest named function whose body the place is in.
const within = ({ f, at }) => { const s = text[f]; for (const m of [...s.slice(0, at).matchAll(/function\s+(\w+)\s*\(/g)].reverse()) { let i = s.indexOf('{', m.index), depth = 0; for (; i < s.length; i++) { if (s[i] === '{') depth++; else if (s[i] === '}' && !--depth) break; } if (i > at) return m[1]; } return '(no function)'; };

test('the check has the whole app in front of it', () => { for (const f of ['rc/app.js', 'rc/sampledesk.js', 'rc/index.html', 'rc/styles.css', 'rc/vendor/lame-1.2.1.js', 'rc/knowledge/tools-router.js']) assert.ok(text[f] && text[f].length > 1000, f + ' was not read'); });
// (A comment that says `fetch()` has nothing between its brackets; a call always has.)
test('three places can reach the network, and they are the three he agreed to', () => {
  assert.deepEqual(sites(/\bfetch\s*\(\s*(?!\))/g).map(s => s.f + ' ' + within(s)).sort(), ['rc/app.js loadSampleUrl', 'rc/sampledesk.js askTitle', 'rc/sampledesk.js engine']);
});
test('nothing else in the app can send or load anything', () => {
  const other = /\b(XMLHttpRequest|sendBeacon|WebSocket|WebTransport|EventSource|RTCPeerConnection|importScripts|serviceWorker|new\s+Image)\b|\bimport\s*\(|createElement\(\s*['"](img|script|iframe|link|object|embed|audio|video|source)['"]|@import|window\.fetch|\[['"]fetch['"]\]/g;
  assert.deepEqual(sites(other).map(s => s.f + ' ' + s.found), []);
});
test('the only addresses in the app are the ones the rule names', () => {
  const allowed = ['http://www.w3.org/2000/svg', 'https://www.youtube.com/oembed?format=json&url=', 'https://www.youtube.com/watch?v=', 'https://dl.dropboxusercontent.com', 'http://127.0.0.1:8798'];
  assert.deepEqual([...new Set(files.filter(f => !/vendor/.test(f)).flatMap(f => [...text[f].matchAll(/(?:https?|wss?):\/\/[^\s'"`<>)]+/g)].map(m => m[0])))].filter(u => !allowed.includes(u)), []);
  for (const m of [...text['rc/index.html'].matchAll(/\b(?:src|href)\s*=\s*"([^"]*)"/g), ...text['rc/styles.css'].matchAll(/url\(([^)]*)\)/g)]) assert.ok(!/^['"]?(?:[a-z]+:)?\/\//i.test(m[1]), 'loaded from elsewhere: ' + m[1]);
});
test('nothing in the app can write, rename or remove a file in a folder he shows it', () => {
  assert.deepEqual(sites(/createWritable|getFileHandle|getDirectoryHandle|removeEntry|showSaveFilePicker|showDirectoryPicker|requestPermission\s*\(\s*\{\s*mode/g).map(s => s.f + ' ' + s.found), []);
});
