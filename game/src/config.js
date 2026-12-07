// Garuda Kickoff — semua konstanta dan utilitas kecil permainan.
// Koordinat logis: lapangan digambar di 1280x720 lalu di-scale ke jendela.

export const VIEW = { width: 1280, height: 720 };

// Lapangan 1100x512 px. Mulut gawang setinggi 148 px (74 ke atas/bawah
// dari tengah y=360), jaring menjorok 26 px ke luar garis gawang.
export const PITCH = { left: 90, top: 104, right: 1190, bottom: 616, goalHalf: 74, goalDepth: 26 };

// Satu laga = 90 detik nyata, ditampilkan sebagai 90 menit (1 detik = 1 menit).
export const MATCH_SECONDS = 90;

export const BALL = {
  radius: 9,
  friction: 0.985, // per frame 60 fps: damp = friction^(dt*60)
  stopSpeed: 6,
  maxShotSpeed: 1180,
  minShotSpeed: 620,
  passSpeed: 640,
};

export const PLAYER = {
  radius: 16,
  walkSpeed: 235,
  sprintSpeed: 335,
  dribbleFactor: 0.86,
  staminaMax: 100,
  staminaDrain: 30,
  staminaRegen: 16,
  staminaSprintFloor: 18,
  pickupRadius: 27,
  tackleRadius: 24,
  tackleCooldown: 0.9,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'GARUDA',
    fullName: 'Garuda Merah',
    color: '#e11d2e',
    dark: '#8f0f1c',
    trim: '#ffffff',
    attackDir: 1, // menyerang ke kanan (+x)
  },
  away: {
    key: 'away',
    name: 'KOMODO',
    fullName: 'Komodo Biru',
    color: '#2563eb',
    dark: '#173a8a',
    trim: '#ffd23e',
    attackDir: -1, // menyerang ke kiri (-x)
  },
};

// Lima slot formasi. fx adalah fraksi dari gawang sendiri; tim away
// mencerminkan fx menjadi 1 - fx.
export const FORMATION = [
  { role: 'GK', number: 1, fx: 0.04, fy: 0.5 },
  { role: 'DF', number: 2, fx: 0.26, fy: 0.24 },
  { role: 'DF', number: 3, fx: 0.26, fy: 0.76 },
  { role: 'MF', number: 4, fx: 0.5, fy: 0.5 },
  { role: 'FW', number: 5, fx: 0.72, fy: 0.5 },
];

// Umbul-umbul sudut lapangan: tiang pendek + bendera segitiga kecil di
// tiap pojok, warnanya selang-seling merah Garuda dan biru Komodo.
export const CORNER_FLAG = { pole: 20, colors: ['#e11d2e', '#2563eb'] };

// PRNG deterministik mulberry32 — dipakai preset screenshot (?shot=)
// supaya tiap render dari seed yang sama selalu identik.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
