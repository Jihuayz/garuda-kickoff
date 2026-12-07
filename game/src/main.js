// main.js — titik masuk game: pasang canvas, input, suara, dan loop frame.
import { VIEW } from './config.js';
import { Input } from './input.js';
import { SoundBoard } from './audio.js';
import { Match } from './match.js';
import { renderFrame } from './render.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const input = new Input(canvas);
const sound = new SoundBoard();
const match = new Match(input, sound);
input.onFirstGesture = () => sound.ensure();

// Kanvas menggambar di koordinat logis 1280x720 lalu di-scale ke jendela.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = Math.floor(VIEW.width * scale);
  canvas.height = Math.floor(VIEW.height * scale);
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

// Preset deterministik untuk screenshot: ?shot=start|play|goal|end&seed=1
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) match.applyShotPreset(shot, Number(params.get('seed') || 1) || 1);

// M: bisu / nyalakan suara.
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM') {
    const muted = sound.toggleMute();
    statusEl.textContent = muted ? 'Suara dimatikan.' : 'Suara dinyalakan.';
  }
});

let lastTime = 0;
let lastAnnounced = '';
let lastAnnounceAt = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
  lastTime = now;
  match.update(dt);
  renderFrame(ctx, match, now / 1000);
  // Umumkan status ke screen reader bila berubah (paling cepat tiap 0.5 dtk).
  const text = match.describe();
  if (text !== lastAnnounced && now - lastAnnounceAt > 500) {
    statusEl.textContent = text;
    lastAnnounced = text;
    lastAnnounceAt = now;
  }
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Hook untuk playtest otomatis.
window.__game = {
  match,
  input,
  sound,
  get state() {
    return match.state;
  },
  get score() {
    return { ...match.score };
  },
  get minute() {
    return match.minute;
  },
};
