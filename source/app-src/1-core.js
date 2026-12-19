'use strict';
/* Line Lab: chess opening trainer. Board: chessground (GPL-3.0). Rules: chess.js (BSD-2). Engine: Stockfish (GPL-3.0). */
const { Chess } = window.ChessLib;
const Chessground = window.Chessground;
const DATA = window.DATA;
const EVALS = DATA.evals || {};

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s);
const h = (tag, attrs, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
};
const svg = (paths, vb = '0 0 24 24') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', vb); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.innerHTML = paths; return s; };
const ICON = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  practice: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  drill: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  time: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  puzzle: '<path d="M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3h7z"/>',
  arena: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/><path d="M9.5 6.5L13 3h3v3l-3.5 3.5"/>',
  learn: '<path d="M2 6l10-4 10 4-10 4z"/><path d="M6 8v6c0 1.7 2.7 3 6 3s6-1.3 6-3V8"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  sound: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
};
const icon = k => svg(ICON[k]);
const coachFace = () => svg('<path d="M8 20h9l-1-3c2-1.2 3-3.4 3-6 0-4-3-7-7-7l-1 2-3 1-3 4 1 2 3-1 1 1c-1.5 2-2 4-2 7z" fill="#1a1206" stroke="none"/><circle cx="12.5" cy="8.5" r="1" fill="#ffc46b" stroke="none"/>');
const fkey = fen => fen.split(' ').slice(0, 4).join(' ');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const DAY = 864e5, MIN = 6e4;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');
const moveNum = (ply) => Math.floor(ply / 2) + 1 + (ply % 2 ? '...' : '.');

/* ---------- settings ---------- */
const SK = 'linelab-settings';
const SET_DEFAULT = { notes: 'auto', arrows: 'notes', evalBar: true, board: 'default', pieces: 'lichess', size: 'm', text: 'd', skipShared: true, confetti: true, sound: true, arenaLevel: 6, retention: 0.9, newPerDay: 15 };
const SET = Object.assign({}, SET_DEFAULT, (() => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch { return {}; } })());
const saveSet = () => { try { localStorage.setItem(SK, JSON.stringify(SET)); } catch {} applyLooks(); };
function applyLooks() {
  const r = document.documentElement.style;
  r.setProperty('--bs', { s: '420px', m: '540px', l: '660px', full: '2000px' }[SET.size] || '540px');
  r.setProperty('--coach', { d: '1rem', l: '1.15rem', xl: '1.32rem' }[SET.text] || '1rem');
  if (window.SF_CDN) SET.pieces = 'lichess';
  document.body.className = `bt-${SET.board} ps-${SET.pieces}`;
}

/* ---------- sound (synthesised, so nothing extra to download) ---------- */
let AC = null;
function sound(kind) {
  if (!SET.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime;
    const tone = (f, d, type = 'sine', v = 0.18, at = 0) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v, t + at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + at + d); o.connect(g).connect(AC.destination); o.start(t + at); o.stop(t + at + d + 0.02); };
    const knock = (v = 0.5, f = 1800) => { const len = 0.06, b = AC.createBuffer(1, AC.sampleRate * len, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6); const s = AC.createBufferSource(); s.buffer = b; const fl = AC.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 1.2; const g = AC.createGain(); g.gain.value = v; s.connect(fl).connect(g).connect(AC.destination); s.start(t); };
    if (kind === 'move') knock(0.9, 1500);
    else if (kind === 'capture') { knock(1, 1100); knock(0.6, 2400); }
    else if (kind === 'good') { tone(660, 0.12, 'sine', 0.12); tone(990, 0.18, 'sine', 0.1, 0.07); }
    else if (kind === 'bad') { tone(220, 0.22, 'triangle', 0.16); tone(180, 0.25, 'triangle', 0.12, 0.08); }
    else if (kind === 'done') { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'sine', 0.1, i * 0.08)); }
  } catch {}
}

/* ---------- confetti ---------- */
function confetti() {
  if (!SET.confetti) return;
  const c = $('#confetti'); const x = c.getContext('2d'); const W = c.width = innerWidth, H = c.height = innerHeight;
  const cols = ['#f0a640', '#ffc46b', '#47c98b', '#5aa9f0', '#ef5d5d', '#ffffff'];
  const ps = Array.from({ length: 140 }, () => ({ x: W / 2 + (Math.random() - .5) * 200, y: H * 0.35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 4, r: Math.random() * 6 + 4, c: cols[Math.random() * cols.length | 0], a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  let f = 0; cancelAnimationFrame(confetti.raf);
  const step = () => { x.clearRect(0, 0, W, H); for (const p of ps) { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); } if (++f < 150) confetti.raf = requestAnimationFrame(step); else x.clearRect(0, 0, W, H); };
  step();
}

/* ---------- clipboard and downloads that also work inside the Claude viewer ---------- */
async function copyText(text, what) {
  try { await navigator.clipboard.writeText(text); toast(`${what} copied`); return; } catch {}
  try { const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (ok) { toast(`${what} copied`); return; } } catch {}
  openModal(what, h('p', { class: 'desc' }, 'Copying is blocked here. Select the text below and copy it.'), (() => { const t = h('textarea', { class: 'code', readonly: true }); t.value = text; setTimeout(() => t.select(), 50); return t; })());
}
async function downloadText(name, text) {
  if (inClaude()) {
    try { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename: name, data: text }); toast('Backup saved'); return; } } catch (e) { console.warn(e); }
    return copyText(text, 'Backup');
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove();
}
