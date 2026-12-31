import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn('npx', ['vite', 'preview', '--port', '4176', '--strictPort'], { stdio: 'ignore', shell: true });
const prof = path.resolve('.tmp-chrome-root');
fs.rmSync(prof, { recursive: true, force: true });

const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--ignore-certificate-errors',
  '--window-size=1440,1200', '--remote-debugging-port=9335', `--user-data-dir=${prof}`, 'about:blank',
], { stdio: 'ignore' });

let ws;
try {
  await sleep(2500);
  let targets = [];
  for (let i = 0; i < 20; i++) {
    try {
      targets = await fetch('http://127.0.0.1:9335/json').then((r) => r.json());
      if (targets.some((t) => t.type === 'page')) break;
    } catch {}
    await sleep(500);
  }
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 1;
  const pending = new Map();
  const exceptions = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(String(ev.data));
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  };
  const send = (method, params = {}) => new Promise((res) => { const i = id++; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:4176/' });
  await sleep(8000);
  const r = await send('Runtime.evaluate', {
    expression: `JSON.stringify({
      paths: document.querySelectorAll('svg path').length,
      rechartsSurfaces: document.querySelectorAll('.recharts-surface').length,
      heading: document.querySelector('h1, h2')?.textContent || ''
    })`,
    returnByValue: true,
  });
  console.log('Root Vite check:', r.result.value);
  console.log('Root exceptions:', exceptions.length, exceptions);
  if (exceptions.length > 0) throw new Error('Root JS exception');
  if (JSON.parse(r.result.value).rechartsSurfaces === 0) throw new Error('Lazy Recharts charts did not render');
} finally {
  try { ws?.close(); } catch {}
  chrome.kill('SIGKILL');
  // Windows'ta npx çocuk sürecini de kapatmak için port üzerinden PID bul ve sonlandır
  try {
    const { execSync } = await import('node:child_process');
    const out = execSync('netstat -ano').toString();
    for (const line of out.split('\n')) {
      if (line.includes(':4176') && line.includes('LISTENING')) {
        const pid = Number(line.trim().split(/\s+/).pop());
        if (pid) try { process.kill(pid, 'SIGKILL'); } catch {}
      }
    }
  } catch {}
  srv.kill('SIGKILL');
  await sleep(1000);
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
}
console.log('Root preview browser verification PASSED');
