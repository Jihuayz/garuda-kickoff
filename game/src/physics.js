// physics.js — gerak pemain dan bola, tabrakan, operan, tembakan, tekel.
import { BALL, PITCH, PLAYER, clamp, distance } from './config.js';

export function createBall() {
  // Tengah lapangan: x=(90+1190)/2=640, y=(104+616)/2=360.
  return { x: 640, y: 360, z: 0, vx: 0, vy: 0, vz: 0, spin: 0 };
}

export function createPlayer(team, slot, index) {
  const fx = team === 'away' ? 1 - slot.fx : slot.fx;
  const x = PITCH.left + fx * (PITCH.right - PITCH.left);
  const y = PITCH.top + slot.fy * (PITCH.bottom - PITCH.top);
  return {
    team, // key tim: 'home' atau 'away'
    role: slot.role,
    number: slot.number,
    x,
    y,
    vx: 0,
    vy: 0,
    faceX: team === 'home' ? 1 : -1,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    tackleTimer: 0,
    aiTimer: 0,
    aiTarget: null,
    homeX: 0, // diisi match.js dari posisi awal
    homeY: 0,
    controlled: index === 4, // FW nomor 5 adalah pemain yang dikontrol awal
  };
}

export function resetPositions(players) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = PLAYER.staminaMax;
    p.tackleTimer = 0;
  }
}

export function movePlayer(player, dirX, dirY, speed, dt) {
  const len = Math.hypot(dirX, dirY);
  if (len > 0.001) {
    const nx = dirX / len;
    const ny = dirY / len;
    player.x += nx * speed * dt;
    player.y += ny * speed * dt;
    player.faceX = nx;
    player.faceY = ny;
  }
  if (player.role === 'GK') {
    const box = goalkeeperBox(player.team);
    player.x = clamp(player.x, box.left, box.right);
    player.y = clamp(player.y, box.top, box.bottom);
  }
  player.x = clamp(player.x, PITCH.left - 6, PITCH.right + 6);
  player.y = clamp(player.y, PITCH.top - 6, PITCH.bottom + 6);
}

// Kotak penalti kiper: 150 px dari garis gawang, top/bottom = top+90 / bottom-90.
export function goalkeeperBox(teamKey) {
  return teamKey === 'home'
    ? { left: 86, right: 240, top: 194, bottom: 526 }
    : { left: 1040, right: 1194, top: 194, bottom: 526 };
}

export function attackedGoalCenter(teamKey) {
  return teamKey === 'home' ? { x: 1190, y: 360 } : { x: 90, y: 360 };
}

export function ownGoalCenter(teamKey) {
  return teamKey === 'home' ? { x: 90, y: 360 } : { x: 1190, y: 360 };
}

// Majukan bola satu frame. Return 'home'/'away' bila terjadi gol, else null.
export function stepBall(ball, dt) {
  const damp = Math.pow(BALL.friction, dt * 60);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 1500 * dt; // gravitasi
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < BALL.stopSpeed && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const inMouth = Math.abs(ball.y - 360) <= PITCH.goalHalf;

  // Garis kiri — gawang Garuda; gol untuk Komodo bila masuk di bawah mistar.
  if (ball.x - BALL.radius < PITCH.left) {
    if (inMouth && ball.z < 46) return 'away';
    ball.x = PITCH.left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * (inMouth ? 0.4 : 0.55); // di atas mistar: pantul lebih pelan
  }
  // Garis kanan — gawang Komodo; gol untuk Garuda.
  if (ball.x + BALL.radius > PITCH.right) {
    if (inMouth && ball.z < 46) return 'home';
    ball.x = PITCH.right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * (inMouth ? 0.4 : 0.55);
  }

  // Tiang: 4 titik (x=90/1190, y=360±74). Pantulkan velocity terhadap
  // normal tiang bila bola menyentuh lingkaran r=14 di sekitar tiang.
  const posts = [
    [90, 360 - PITCH.goalHalf],
    [90, 360 + PITCH.goalHalf],
    [1190, 360 - PITCH.goalHalf],
    [1190, 360 + PITCH.goalHalf],
  ];
  for (const [px, py] of posts) {
    const dx = ball.x - px;
    const dy = ball.y - py;
    const d = Math.hypot(dx, dy);
    if (d < 14 && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.8;
        ball.vy *= 0.8;
      }
      ball.x = px + nx * 14;
      ball.y = py + ny * 14;
    }
  }

  // Dinding atas/bawah lapangan.
  if (ball.y - BALL.radius < PITCH.top) {
    ball.y = PITCH.top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL.radius > PITCH.bottom) {
    ball.y = PITCH.bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

export function nearestPlayerToBall(players, ball, maxRadius) {
  let best = null;
  let bestDist = maxRadius;
  for (const p of players) {
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

// Tempel bola di depan pembawa: 16+9-2 = 23 px searah hadap.
export function dribbleBall(ball, carrier) {
  ball.x = carrier.x + carrier.faceX * 23;
  ball.y = carrier.y + carrier.faceY * 23;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

export function passBall(ball, from, targetX, targetY) {
  const dx = targetX - from.x;
  const dy = targetY - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 12) return false;
  const speed = Math.min(BALL.passSpeed + len * 0.35, 880);
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = 0;
  ball.z = 0;
  return true;
}

export function shootBall(ball, shooter, power) {
  const goal = attackedGoalCenter(shooter.team);
  const aimY = 360 + shooter.faceY * 46 * (0.4 + power);
  const dx = goal.x - shooter.x;
  const dy = aimY - shooter.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = BALL.minShotSpeed + (BALL.maxShotSpeed - BALL.minShotSpeed) * power;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = 170 + power * 260;
  ball.z = 2;
  return speed;
}

export function tryTackle(defender, carrier, ball) {
  if (defender.tackleTimer > 0) return false;
  if (distance(defender.x, defender.y, carrier.x, carrier.y) > PLAYER.tackleRadius + 6) return false;
  defender.tackleTimer = PLAYER.tackleCooldown;
  ball.vx = defender.faceX * 260;
  ball.vy = defender.faceY * 260;
  ball.vz = 0;
  return true;
}

export function tickCooldowns(players, dt) {
  for (const p of players) {
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
  }
}
