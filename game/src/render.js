// render.js — menggambar satu frame ke canvas 1280x720.
// Urutan: tribun → lapangan → gawang → pemain (y naik) → bola →
// konfeti → HUD (selalu di atas, tanpa goyangan).
import { CORNER_FLAG, PITCH, TEAMS, VIEW, clamp } from './config.js';

const CROWD_COLORS = ['#ff5a5a', '#ffd23e', '#7ec8ff', '#ffffff', '#ff9f43', '#c084fc'];
const HELP_TEXT =
  'WASD / Panah: gerak • Spasi (tahan): tembak • X: oper • Klik: oper ke titik • Shift: sprint • M: bisu';

export function renderFrame(ctx, match, time) {
  ctx.save();
  if (match.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * match.shake, (Math.random() - 0.5) * match.shake);
  }
  drawStands(ctx, match, time);
  drawPitch(ctx);
  drawCornerFlags(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, match, time);
  drawBall(ctx, match);
  drawConfetti(ctx, match);
  ctx.restore();
  drawHud(ctx, match, time);
}

function drawStands(ctx, match, time) {
  ctx.fillStyle = '#0e2a18';
  ctx.fillRect(-12, -12, VIEW.width + 24, VIEW.height + 24);
  const excitement = 0.25 + match.crowd * 0.75;

  // Papan iklan atas (y 66..90) dan bawah (y 630..654).
  const boards = [
    { text: 'GARUDA KICKOFF', color: '#e11d2e' },
    { text: 'SEPAK BOLA 5v5', color: '#2563eb' },
    { text: 'STADION MERAH PUTIH', color: '#ffd23e' },
    { text: 'GARUDA KICKOFF', color: '#e11d2e' },
  ];
  const xs = [200, 500, 800, 1100];
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = boards[i].color;
    ctx.fillRect(xs[i] - 130, 66, 260, 24);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(boards[i].text, xs[i], 78);
    ctx.fillStyle = boards[i].color;
    ctx.fillRect(xs[i] - 130, 630, 260, 24);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(boards[i].text, xs[i], 642);
  }

  // Penonton atas (3 baris) dan bawah (3 baris), 46 kolom.
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 46; col++) {
      const x = 30 + col * 27 + (row % 2 ? 12 : 0);
      const hop = Math.max(0, Math.sin(time * 6 + col * 1.7 + row * 2.4)) * excitement * 7;
      ctx.globalAlpha = 0.55 + excitement * 0.45;
      ctx.fillStyle = CROWD_COLORS[(row * 46 + col) % CROWD_COLORS.length];
      ctx.beginPath();
      ctx.arc(x, 16 + row * 20 - hop, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, 668 + row * 20 - hop, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Penonton kiri/kanan: 12 baris.
  for (let row = 0; row < 12; row++) {
    const y = 130 + row * 40;
    for (const [x, phase] of [
      [22, 0],
      [44, 1],
      [1236, 1],
      [1258, 0],
    ]) {
      const hop = Math.max(0, Math.sin(time * 6 + row * 2.1 + phase)) * excitement * 7;
      ctx.fillStyle = CROWD_COLORS[(row + phase) % CROWD_COLORS.length];
      ctx.beginPath();
      ctx.arc(x, y - hop, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx) {
  const stripeW = (PITCH.right - PITCH.left) / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  // Garis tengah.
  ctx.beginPath();
  ctx.moveTo(640, PITCH.top);
  ctx.lineTo(640, PITCH.bottom);
  ctx.stroke();
  // Lingkaran tengah + titik tengah.
  ctx.beginPath();
  ctx.arc(640, 360, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(640, 360, 4, 0, Math.PI * 2);
  ctx.fill();

  for (const left of [true, false]) {
    const gx = left ? PITCH.left : PITCH.right;
    const dir = left ? 1 : -1;
    // Kotak penalti: 150 px dalam, top+92 sampai bottom-92 (tinggi 328).
    ctx.strokeRect(left ? gx : gx - 150, PITCH.top + 92, 150, 328);
    // Kotak gawang: 62 px dalam, top+176 sampai bottom-176.
    ctx.strokeRect(left ? gx : gx - 62, PITCH.top + 176, 62, 264);
    // Titik penalti, 108 px dari garis gawang.
    ctx.beginPath();
    ctx.arc(gx + dir * 108, 360, 4, 0, Math.PI * 2);
    ctx.fill();
    // Busur penalti r=52, pusat di garis+150, sudut ±60° menghadap lapangan.
    ctx.beginPath();
    ctx.arc(
      gx + dir * 150,
      360,
      52,
      left ? -Math.PI / 3 : Math.PI - Math.PI / 3,
      left ? Math.PI / 3 : Math.PI + Math.PI / 3,
    );
    ctx.stroke();
  }

  // Busur sudut r=18, menghadap ke dalam lapangan.
  const corners = [
    [PITCH.left, PITCH.top, 0, Math.PI / 2],
    [PITCH.right, PITCH.top, Math.PI / 2, Math.PI],
    [PITCH.left, PITCH.bottom, -Math.PI / 2, 0],
    [PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5],
  ];
  for (const [x, y, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(x, y, 18, a0, a1);
    ctx.stroke();
  }
}

function drawCornerFlags(ctx) {
  // Umbul-umbul di tiap pojok: tiang putih miring ke tengah lapangan
  // dengan bendera segitiga kecil di ujungnya.
  const corners = [
    { x: PITCH.left, y: PITCH.top, dx: 1, dy: 1 },
    { x: PITCH.right, y: PITCH.top, dx: -1, dy: 1 },
    { x: PITCH.left, y: PITCH.bottom, dx: 1, dy: -1 },
    { x: PITCH.right, y: PITCH.bottom, dx: -1, dy: -1 },
  ];
  corners.forEach((c, i) => {
    const inv = 1 / Math.SQRT2;
    const ux = c.dx * inv;
    const uy = c.dy * inv;
    const tipX = c.x + ux * CORNER_FLAG.pole;
    const tipY = c.y + uy * CORNER_FLAG.pole;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    // Bendera segitiga: alas di ujung tiang, menjorok menyamping.
    const px = -uy;
    const py = ux;
    ctx.fillStyle = CORNER_FLAG.colors[i % CORNER_FLAG.colors.length];
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + ux * 13 + px * 6, tipY + uy * 13 + py * 6);
    ctx.lineTo(tipX + px * 12, tipY + py * 12);
    ctx.closePath();
    ctx.fill();
  });
}

function drawGoals(ctx) {
  for (const left of [true, false]) {
    const gx = left ? PITCH.left : PITCH.right;
    const dir = left ? -1 : 1; // jaring menjorok ke luar garis
    const nx = left ? gx - PITCH.goalDepth : gx;
    const top = 360 - PITCH.goalHalf;
    // Jaring + mesh.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(nx, top, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const x = nx + (PITCH.goalDepth * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + PITCH.goalHalf * 2);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      const y = top + (PITCH.goalHalf * 2 * i) / 6;
      ctx.beginPath();
      ctx.moveTo(nx, y);
      ctx.lineTo(nx + PITCH.goalDepth, y);
      ctx.stroke();
    }
    // Tiang + mistar putih (bentuk U dari garis ke luar), lebar 5.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, 360 - PITCH.goalHalf);
    ctx.lineTo(gx + dir * PITCH.goalDepth, 360 - PITCH.goalHalf);
    ctx.lineTo(gx + dir * PITCH.goalDepth, 360 + PITCH.goalHalf);
    ctx.lineTo(gx, 360 + PITCH.goalHalf);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const y of [360 - PITCH.goalHalf, 360 + PITCH.goalHalf]) {
      ctx.beginPath();
      ctx.arc(gx, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayers(ctx, match, time) {
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    const team = TEAMS[p.team];
    const bob = p.sprinting ? Math.sin(time * 18 + p.number) * 1.5 : 0;
    const y = p.y + bob;
    // Bayangan.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cincin + panah penanda pemain yang dikontrol.
    if (p.controlled && match.state !== 'title') {
      const pulse = Math.sin(time * 5) * 2.5;
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, y, 20 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(p.x, y - 30 - pulse);
      ctx.lineTo(p.x - 6, y - 40 - pulse);
      ctx.lineTo(p.x + 6, y - 40 - pulse);
      ctx.closePath();
      ctx.fill();
    }
    // Badan: lingkaran warna tim + cincin trim.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, y, 11, 0, Math.PI * 2);
    ctx.stroke();
    // Arah hadap.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, y);
    ctx.lineTo(p.x + p.faceX * 15, y + p.faceY * 15);
    ctx.stroke();
    // Nomor punggung.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, y + 0.5);
    // Bar stamina (hanya pemain kontrol saat laga berjalan).
    if (p.controlled && match.state === 'play') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - 22, p.y + 24, 44, 6);
      ctx.fillStyle = p.stamina <= 35 ? '#ff5a5a' : '#37c978';
      ctx.fillRect(p.x - 22, p.y + 24, 44 * clamp(p.stamina / 100, 0, 1), 6);
    }
  }
}

function drawBall(ctx, match) {
  const ball = match.ball;
  const scale = clamp(1 - ball.z / 260, 0.25, 1);
  const by = ball.y - ball.z * 0.55;
  // Bayangan mengecil saat bola melambung.
  ctx.fillStyle = `rgba(0,0,0,${0.3 * scale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 8, 10 * scale + 2, 4 * scale + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagon tengah + 3 panel kecil yang berputar mengikuti spin.
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3.2, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 6, by + Math.sin(a) * 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawConfetti(ctx, match) {
  for (const c of match.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, match, time) {
  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Papan skor atas-tengah: "GARUDA H — A KOMODO" + jam "N'".
  const scoreText = `GARUDA ${match.score.home} — ${match.score.away} KOMODO`;
  const clockText = `${match.minute}'`;
  ctx.font = 'bold 26px system-ui, sans-serif';
  const scoreW = ctx.measureText(scoreText).width;
  ctx.font = 'bold 22px system-ui, sans-serif';
  const clockW = ctx.measureText(clockText).width;
  const pad = 16;
  const gap = 12 + 14;
  const boxW = pad * 2 + scoreW + gap + clockW;
  const boxX = cx - boxW / 2;
  roundRect(ctx, boxX, 8, boxW, 46, 10);
  ctx.fillStyle = 'rgba(8,20,12,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#e11d2e';
  ctx.fillRect(boxX, 14, 6, 34);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(boxX + boxW - 6, 14, 6, 34);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(scoreText, boxX + pad + 6, 31);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(clockText, boxX + pad + 6 + scoreW + gap, 31);
  ctx.textAlign = 'center';

  // Label status — pil gelap di bawah lapangan (y 662..684).
  const statusText =
    match.state === 'title'
      ? 'Laga persahabatan — Stadion Merah Putih'
      : match.state === 'kickoff'
        ? 'KICKOFF'
        : match.state === 'goal'
          ? 'SELEBRASI GOL'
          : match.state === 'fulltime'
            ? 'PERTANDINGAN SELESAI'
            : 'Babak 1 — 90 menit (1 detik = 1 menit)';
  ctx.font = '13px system-ui, sans-serif';
  const pillW = ctx.measureText(statusText).width + 28;
  roundRect(ctx, cx - pillW / 2, VIEW.height - 58, pillW, 22, 11);
  ctx.fillStyle = 'rgba(8,20,12,0.8)';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(statusText, cx, VIEW.height - 58 + 11);

  // Meter tembakan saat Spasi ditahan.
  if (match.state === 'play' && match.charge > 0) {
    const bw = 220;
    const bx = cx - bw / 2;
    const by = VIEW.height - 96;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('TEMBAKAN — lepas Spasi untuk menembak!', cx, by - 8);
    roundRect(ctx, bx - 6, by, bw + 12, 14, 7);
    ctx.fillStyle = 'rgba(8,20,12,0.85)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(bx, by, bw, 14);
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#ffd23e');
    grad.addColorStop(1, '#e11d2e');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, bw * match.charge, 14);
  }

  // Bar bantuan kontrol — dengan latar pil gelap supaya tetap terbaca
  // di atas penonton yang ramai di tepi bawah layar.
  if (match.state === 'play' || match.state === 'kickoff') {
    ctx.font = '13px system-ui, sans-serif';
    const helpW = ctx.measureText(HELP_TEXT).width + 24;
    roundRect(ctx, cx - helpW / 2, VIEW.height - 27, helpW, 20, 10);
    ctx.fillStyle = 'rgba(8,20,12,0.65)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(HELP_TEXT, cx, VIEW.height - 16);
  }

  // Spanduk tengah (gol / full time).
  if (match.banner) {
    const b = match.banner;
    ctx.globalAlpha = clamp(b.timer, 0, 1) * 0.96;
    roundRect(ctx, cx - 330, 250, 660, 132, 16);
    ctx.fillStyle = 'rgba(8,20,12,0.82)';
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(b.text, cx, 302);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(b.sub, cx, 348);
    ctx.globalAlpha = 1;
  }

  // Layar judul.
  if (match.state === 'title') {
    ctx.fillStyle = 'rgba(6,18,10,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('GARUDA KICKOFF', cx, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('Garuda Merah vs Komodo Biru — 5 lawan 5', cx, 300);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('90 detik = 90 menit laga. Cetak gol sebanyak-banyaknya sebelum peluit panjang!', cx, 336);
    ctx.globalAlpha = 0.65 + Math.sin(time * 4) * 0.35;
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Tekan ENTER atau klik untuk kickoff', cx, 420);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(HELP_TEXT, cx, 470);
  }

  // Layar akhir: ajakan main lagi (di bawah spanduk FULL TIME).
  if (match.state === 'fulltime') {
    ctx.globalAlpha = 0.65 + Math.sin(time * 4) * 0.35;
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Tekan R atau ENTER untuk main lagi', cx, 420);
    ctx.globalAlpha = 1;
  }

  // Kickoff: hitung mundur singkat.
  if (match.state === 'kickoff') {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('Siap...', cx, 300);
  }
}

// Path kotak bersudut membulat (tanpa Path2D).
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
