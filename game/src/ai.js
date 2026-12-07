// ai.js — otak pemain non-manusia: kiper, pembawa bola, pendukung,
// dan penjaga saat bertahan.
import { PITCH, PLAYER, clamp, distance } from './config.js';
import { attackedGoalCenter, goalkeeperBox, movePlayer, ownGoalCenter } from './physics.js';

// Gerak ke target bila masih jauh; berhenti bila sudah dalam 4 px.
export function seek(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;
  movePlayer(player, dx / d, dy / d, speed, dt);
}

// Posisi formasi yang bergeser mengikuti bola: tim ikut naik saat bola
// maju, dan melebar mengikuti sisi bola.
export function formationSpot(player, ball, teamKey) {
  const dir = teamKey === 'home' ? 1 : -1;
  const shift = clamp((ball.x - 640) / 550, -1, 1);
  const push = player.role === 'FW' ? 0.16 : player.role === 'MF' ? 0.1 : 0.04;
  const x = clamp(player.homeX + dir * shift * push * 1100, 100, 1180);
  const yPull = player.role === 'MF' || player.role === 'FW' ? 0.12 : 0.05;
  const y = clamp(player.homeY + (ball.y - player.homeY) * yPull, 116, 604);
  return { x, y };
}

export function goalkeeperThink(gk, ball, dt) {
  const box = goalkeeperBox(gk.team);
  const own = ownGoalCenter(gk.team);
  const baseX = gk.team === 'home' ? 116 : 1174;
  const targetY = clamp(360 + (ball.y - 360) * 0.42, box.top + 14, box.bottom - 14);
  const incoming = gk.team === 'home' ? ball.vx < -260 : ball.vx > 260;
  const distGoal = distance(ball.x, ball.y, own.x, own.y);
  if (incoming && distGoal < 330 && ball.z < 60) {
    // Terjang titik potong: proyeksikan bola ke garis gawang sendiri.
    const t = Math.abs(own.x - ball.x) / Math.abs(ball.vx);
    const interceptY = clamp(ball.y + ball.vy * t, box.top, box.bottom);
    seek(gk, own.x, interceptY, PLAYER.walkSpeed * 1.9, dt);
    return;
  }
  seek(gk, baseX, targetY, PLAYER.walkSpeed * 0.9, dt);
}

function nearestFoeTo(p, players) {
  let best = null;
  let bestDist = Infinity;
  for (const q of players) {
    if (q.team === p.team) continue;
    const d = distance(p.x, p.y, q.x, q.y);
    if (d < bestDist) {
      bestDist = d;
      best = q;
    }
  }
  return best;
}

// Satu langkah AI untuk semua pemain non-kontrol. Return aksi tembak/oper
// yang dieksekusi match.js (supaya bunyi dan possession konsisten).
export function stepAI(state, dt) {
  const { ball, players, possession } = state;
  const result = { shootBy: null, passBy: null };
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const ballLoose = !possession && ballSpeed < 60 && ball.z === 0;

  for (const p of players) {
    if (p.controlled) continue;
    if (p.role === 'GK') {
      goalkeeperThink(p, ball, dt);
      continue;
    }
    const isCarrier = possession === p;
    const myTeamHasBall = possession !== null && possession.team === p.team;

    if (isCarrier) {
      const goal = attackedGoalCenter(p.team);
      const distGoal = distance(p.x, p.y, goal.x, goal.y);
      const foe = nearestFoeTo(p, players);
      const pressed = foe !== null && distance(p.x, p.y, foe.x, foe.y) < 52;
      if (distGoal < 250 || (distGoal < 330 && !pressed)) {
        result.shootBy = { player: p, power: clamp(1 - distGoal / 420, 0.45, 0.95) };
        continue;
      }
      // Giring ke gawang, menghindar dari lawan terdekat bila menempel.
      let dx = goal.x - p.x;
      let dy = goal.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d;
      dy /= d;
      if (foe !== null && distance(p.x, p.y, foe.x, foe.y) < 52) {
        const ax = p.x - foe.x;
        const ay = p.y - foe.y;
        const ad = Math.hypot(ax, ay) || 1;
        dx += (ax / ad) * 0.9;
        dy += (ay / ad) * 0.9;
      }
      movePlayer(p, dx, dy, PLAYER.walkSpeed * 0.88, dt);
      continue;
    }

    if (myTeamHasBall) {
      // Rekan non-GK terdekat dengan bola berlari mendukung ke depan;
      // sisanya kembali ke titik formasinya.
      const mates = players.filter(
        (q) => q.team === p.team && q.role !== 'GK' && !q.controlled && q !== possession,
      );
      let nearest = null;
      let nearestDist = Infinity;
      for (const q of mates) {
        const d = distance(q.x, q.y, ball.x, ball.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = q;
        }
      }
      if (nearest === p) {
        const goal = attackedGoalCenter(p.team);
        const tx = clamp(possession.x + (goal.x - possession.x) * 0.28, PITCH.left + 10, PITCH.right - 10);
        const ty = clamp(possession.y + (goal.y - possession.y) * 0.28, PITCH.top + 10, PITCH.bottom - 10);
        seek(p, tx, ty, PLAYER.walkSpeed * 0.95, dt);
      } else {
        const spot = formationSpot(p, ball, p.team);
        seek(p, spot.x, spot.y, PLAYER.walkSpeed * 0.75, dt);
      }
      continue;
    }

    // Bertahan: rekan terdekat menekan pembawa / mengejar bola lepas,
    // sisanya mundur menjaga garis antara bola dan gawang sendiri.
    const mates = players.filter(
      (q) => q.team === p.team && q.role !== 'GK' && !q.controlled,
    );
    let nearest = null;
    let nearestDist = Infinity;
    for (const q of mates) {
      const d = distance(q.x, q.y, ball.x, ball.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = q;
      }
    }
    if (nearest === p) {
      if (ballLoose) seek(p, ball.x, ball.y, PLAYER.walkSpeed * 1.05, dt);
      else if (possession) seek(p, possession.x, possession.y, PLAYER.walkSpeed * 0.98, dt);
      else seek(p, ball.x, ball.y, PLAYER.walkSpeed * 0.98, dt);
    } else {
      const spot = formationSpot(p, ball, p.team);
      const own = ownGoalCenter(p.team);
      const guardX = spot.x * 0.55 + (own.x + (ball.x - own.x) * 0.3) * 0.45;
      const guardY = spot.y * 0.7 + ball.y * 0.3;
      seek(p, guardX, guardY, PLAYER.walkSpeed * 0.8, dt);
    }
  }
  return result;
}

// Rekan non-GK dengan skor operan tertinggi: searah hadap, cukup jauh,
// dan tidak terlalu jauh.
export function bestPassTarget(passer, players) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const len = Math.hypot(dx, dy);
    if (len < 30) continue;
    const dot = (dx * passer.faceX + dy * passer.faceY) / len;
    if (dot <= -0.2) continue;
    const score = dot * 2 + (len * 0.6) / 400 - len / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Rekan (boleh GK) terdekat dengan titik (x, y) — untuk oper klik mouse.
export function passTargetNearPoint(passer, players, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const mate of players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const d = distance(mate.x, mate.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = mate;
    }
  }
  return best;
}
