// 앱 아이콘 · 시작 화면 PNG 만들기 (사용자 2026-11-19 로고 후보 E 「M + 화살표」): node tools/icons.mjs
//   그림 원본 = 아래 GLYPH (108 판 — 안드로이드 적응형 아이콘과 같은 좌표). 웹 로고 (src/pages/TopBar.jsx AppMark) · 벡터
//   (res/drawable/ic_launcher_mark.xml · ic_stat_mdmp.xml) 도 같은 좌표 — 그림을 바꾸면 셋 다 바꾸고 이것을 다시 돌린다.
//   학생 = 파랑 (main) · 교관 = 남색 (src/instructor — 같은 이름 파일이 main 을 덮는다)
//   만드는 것: mipmap-*/ic_launcher.png · ic_launcher_round.png (안드로이드 7 이하 — 8 이상은 적응형 벡터) · drawable*/splash.png
//   크롬 (headless) 으로 그린다
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const BLUE = '#3182F6', NAVY = '#1B2A41';
export const GLYPH = '<path d="M34 76 L34 38 L54 60 L72 38" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>'
  + '<path d="M62 33 L78 31 L76 47 Z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>';
const RES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'android', 'app', 'src');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const DENS = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const SPLASH = { '': [480, 320], 'land-mdpi': [480, 320], 'land-hdpi': [800, 480], 'land-xhdpi': [1280, 720], 'land-xxhdpi': [1600, 960], 'land-xxxhdpi': [1920, 1280],
  'port-mdpi': [320, 480], 'port-hdpi': [480, 800], 'port-xhdpi': [720, 1280], 'port-xxhdpi': [960, 1600], 'port-xxxhdpi': [1280, 1920] };

// 보이는 칸 = 108 판의 가운데 72 (18 ~ 90)
const tile = (bg, round, i = 3) => round
  ? `<circle cx="54" cy="54" r="${36 - i}" fill="${bg}"/><g transform="translate(54 54) scale(0.86) translate(-54 -54)">${GLYPH}</g>` // 동그라미 = 86% (적응형 ic_launcher_mark 와 같게)
  : `<rect x="${18 + i}" y="${18 + i}" width="${72 - 2 * i}" height="${72 - 2 * i}" rx="${(72 - 2 * i) * 0.22}" fill="${bg}"/>${GLYPH}`;
const icon = (bg, round, s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="18 18 72 72">${tile(bg, round)}</svg>`;
const splash = (bg, w, h) => { const s = Math.round(Math.min(w, h) * 0.3);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#fff"/><svg x="${(w - s) / 2}" y="${(h - s) / 2}" width="${s}" height="${s}" viewBox="18 18 72 72">${tile(bg, false, 0)}</svg></svg>`; };

const jobs = [];
for (const [flavor, bg] of [['main', BLUE], ['instructor', NAVY]]) {
  for (const [d, s] of Object.entries(DENS)) {
    jobs.push([path.join(RES, flavor, 'res', `mipmap-${d}`, 'ic_launcher.png'), icon(bg, false, s), s, s]);
    jobs.push([path.join(RES, flavor, 'res', `mipmap-${d}`, 'ic_launcher_round.png'), icon(bg, true, s), s, s]);
  }
  for (const [d, [w, h]] of Object.entries(SPLASH)) jobs.push([path.join(RES, flavor, 'res', d ? `drawable-${d}` : 'drawable', 'splash.png'), splash(bg, w, h), w, h]);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9500 + Math.floor(Math.random() * 300);
const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'icons-')), '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 80 && !t; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); } catch { await sleep(250); } }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
let id = 0; const wait = new Map();
const send = (m, p = {}) => new Promise((ok) => { const i = ++id; wait.set(i, ok); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
await send('Page.enable');
await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }); // 둥근 모서리 밖은 투명
for (const [file, svg, w, h] of jobs) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`) });
  await sleep(250);
  const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
}
proc.kill();
console.log(`${jobs.length}개 만듦`);
process.exit(0);
