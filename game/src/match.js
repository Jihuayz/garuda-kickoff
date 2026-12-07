// match.js — class Match: state machine laga (title, kickoff, play,
// goal, fulltime) plus skor, penguasaan bola, konfeti, dan preset
// deterministik untuk screenshot (?shot=).
import { FORMATION, MATCH_SECONDS, PLAYER, clamp, distance, mulberry32 } from './config.js';
import {
  createBall,
  createPlayer,
  dribbleBall,
  movePlayer,
  nearestPlayerToBall,
  passBall,
  resetPositions,
  shootBall,
  stepBall,
  tickCooldowns,
  tryTackle,
} from './physics.js';
import { bestPassTarget, passTargetNearPoint, stepAI } from './ai.js';

const CONFETTI_COLORS = ['#ffd23e', '#e11d2e', '#2563eb', '#ffffff', '#37c978'];

export class Match {
  constructor(input, sound) {
    this.input = input;
    this.sound = sound;
    this.rng = Math.random;
    this.state = 'title';
    this.score = { home: 0, away: 0 };
    this.elapsed = 0; // detik nyata; ditampilkan sebagai menit laga
    this.kickoffTimer = 0;
    this.goalTimer = 0;
    this.lastScorer = null;
    this.kickoffTeam = 'home';
    this.charge = 0; // kekuatan tembakan 0..1 saat Spasi ditahan
    this.prevShootHeld = false;
    this.gkHoldTimer = 0;
    this.switchTimer = 0;
    this.crowd = 0.25;
    this.shake = 0;
    this.confetti = [];
    this.banner = null;
    this.possession = null;
    this.ball = createBall();
    this.players = [];
    for (const teamKey of ['home', 'away']) {
      FORMATION.forEach((slot, index) => {
        this.players.push(createPlayer(teamKey, slot, index));
      });
    }
    for (const p of this.players) {
      p.homeX = p.x;
      p.homeY = p.y;
    }
    const homeFw = this.players.find((p) => p.team === 'home' && p.role === 'FW');
    this.controlledPlayer = homeFw;
    for (const p of this.players) p.controlled = p === homeFw;
    this.resetForKickoff('home');
    this.state = 'title';
  }

  get minute() {
    return clamp(Math.floor(this.elapsed) + 1, 1, 90);
  }

  get homeScore() {
    return this.score.home;
  }

  get awayScore() {
    return this.score.away;
  }

  // Kalimat status untuk screen reader (#status).
  describe() {
    const s = this.score;
    const m = this.minute;
    if (this.state === 'title') {
      return `Garuda Kickoff. Garuda ${s.home}, Komodo ${s.away}, menit ${m}. Tekan Enter untuk mulai.`;
    }
    if (this.state === 'fulltime') {
      return `Pertandingan selesai. Garuda ${s.home}, Komodo ${s.away}, menit 90.`;
    }
    if (this.state === 'goal') {
      return `Gol! Garuda ${s.home}, Komodo ${s.away}, menit ${m}.`;
    }
    return `Garuda ${s.home}, Komodo ${s.away}, menit ${m}.`;
  }

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.elapsed = 0;
    this.crowd = 0.3;
    this.confetti = [];
    this.banner = null;
    this.kickoffTeam = 'home';
    this.resetForKickoff('home');
    this.state = 'kickoff';
    this.kickoffTimer = 1.4;
    this.sound.whistle(1);
  }

  resetForKickoff(teamKey) {
    resetPositions(this.players);
    this.ball = createBall();
    const fw = this.players.find((p) => p.team === teamKey && p.role === 'FW');
    this.possession = fw ?? null;
    this.charge = 0;
    this.gkHoldTimer = 0;
    this.kickoffTeam = teamKey;
    this.switchControlToCarrier();
    if (this.possession) dribbleBall(this.ball, this.possession);
  }

  switchControlToCarrier() {
    const c = this.possession;
    if (c && c.team === 'home' && c.role !== 'GK') this.setControlled(c);
  }

  setControlled(player) {
    for (const p of this.players) p.controlled = false;
    player.controlled = true;
    this.controlledPlayer = player;
  }

  switchControlToNearestBall() {
    let best = null;
    let bestDist = Infinity;
    for (const p of this.players) {
      if (p.team !== 'home' || p.role === 'GK') continue;
      const d = distance(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (best && best !== this.controlledPlayer) this.setControlled(best);
  }

  update(dt) {
    this.crowd = Math.max(0.12, this.crowd - dt * 0.04);
    this.shake = Math.max(0, this.shake - dt * 26);
    this.updateConfetti(dt);
    if (this.banner) {
      this.banner.timer -= dt;
      if (this.banner.timer <= 0) this.banner = null;
    }

    switch (this.state) {
      case 'title': {
        if (this.input.wasPressed('Enter') || this.input.takeClick()) {
          this.sound.click();
          this.startMatch();
          return;
        }
        this.idleDrift(dt);
        break;
      }
      case 'kickoff': {
        this.kickoffTimer -= dt;
        this.idleDrift(dt);
        if (this.kickoffTimer <= 0) {
          this.state = 'play';
          this.sound.whistle(1);
        }
        break;
      }
      case 'goal': {
        this.goalTimer -= dt;
        if (this.goalTimer <= 0) {
          if (this.elapsed >= MATCH_SECONDS) {
            this.endMatch();
          } else {
            const conceding = this.lastScorer === 'home' ? 'away' : 'home';
            this.resetForKickoff(conceding);
            this.state = 'kickoff';
            this.kickoffTimer = 1.2;
          }
        }
        break;
      }
      case 'fulltime': {
        if (
          this.input.wasPressed('KeyR') ||
          this.input.wasPressed('Enter') ||
          this.input.takeClick()
        ) {
          this.sound.click();
          this.startMatch();
          return;
        }
        this.idleDrift(dt);
        break;
      }
      case 'play': {
        this.elapsed += dt;
        this.updateControlledPlayer(dt);
        const actions = stepAI(this, dt);
        if (actions.shootBy) {
          const { player, power } = actions.shootBy;
          shootBall(this.ball, player, power);
          this.sound.kick(power);
          this.possession = null;
        }
        if (actions.passBy) {
          const { player, target } = actions.passBy;
          if (passBall(this.ball, player, target.x, target.y)) {
            this.sound.pass();
            this.possession = null;
          }
        }
        this.updatePossession(dt);
        const goal = stepBall(this.ball, dt);
        if (goal) {
          this.onGoal(goal);
          return;
        }
        this.tryTackles();
        tickCooldowns(this.players, dt);
        // Kiper menahan bola paling lama 0.55 detik lalu mengoper.
        if (this.possession && this.possession.role === 'GK') {
          this.gkHoldTimer += dt;
          if (this.gkHoldTimer > 0.55) {
            const target = bestPassTarget(this.possession, this.players);
            if (target && passBall(this.ball, this.possession, target.x, target.y)) {
              this.sound.pass();
              this.possession = null;
            }
            this.gkHoldTimer = 0;
          }
        } else {
          this.gkHoldTimer = 0;
        }
        this.switchTimer -= dt;
        if (this.switchTimer <= 0) {
          this.switchTimer = 0.4;
          if (!this.possession || this.possession.team === 'away') {
            this.switchControlToNearestBall();
          }
        }
        if (this.elapsed >= MATCH_SECONDS) this.endMatch();
        break;
      }
      default:
        break;
    }
  }

  updateControlledPlayer(dt) {
    const p = this.controlledPlayer;
    if (!p) return;
    const move = this.input.moveVector();
    const moving = move.x !== 0 || move.y !== 0;
    const wantSprint = this.input.sprinting && p.stamina > PLAYER.staminaSprintFloor && moving;
    let speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (this.possession === p) speed *= PLAYER.dribbleFactor;
    movePlayer(p, move.x, move.y, speed, dt);
    p.sprinting = wantSprint;
    if (wantSprint) {
      p.stamina = clamp(p.stamina - PLAYER.staminaDrain * dt, 0, PLAYER.staminaMax);
    } else {
      p.stamina = clamp(p.stamina + PLAYER.staminaRegen * dt, 0, PLAYER.staminaMax);
    }

    // Oper dengan X.
    if (this.possession === p && this.input.wasPressed('KeyX')) {
      const target = bestPassTarget(p, this.players);
      if (target && passBall(this.ball, p, target.x, target.y)) {
        this.sound.pass();
        this.possession = null;
      }
    }

    // Oper dengan klik mouse (satu klik per frame).
    const click = this.input.takeClick();
    if (click && this.possession === p) {
      const mate = passTargetNearPoint(p, this.players, click.x, click.y);
      let ok = false;
      if (mate) ok = passBall(this.ball, p, mate.x, mate.y);
      if (!ok) ok = passBall(this.ball, p, click.x, click.y);
      if (ok) {
        this.sound.pass();
        this.possession = null;
      }
    }

    // Tembakan: tahan Spasi untuk mengisi, lepas untuk menembak.
    const held = this.input.shootHeld;
    if (this.possession === p && held) {
      this.charge = Math.min(1, this.charge + dt / 0.7);
    }
    if (this.prevShootHeld && !held && this.possession === p && this.charge > 0.08) {
      shootBall(this.ball, p, this.charge);
      this.sound.kick(this.charge);
      this.possession = null;
      this.charge = 0;
    }
    if (!held) this.charge = 0;
    this.prevShootHeld = held;
  }

  updatePossession(dt) {
    if (this.possession) {
      dribbleBall(this.ball, this.possession);
      return;
    }
    if (this.ball.z > 40 || Math.hypot(this.ball.vx, this.ball.vy) > 520) return;
    const near = nearestPlayerToBall(this.players, this.ball, PLAYER.pickupRadius);
    if (near) {
      this.possession = near;
      this.switchControlToCarrier();
      dribbleBall(this.ball, near);
    }
  }

  tryTackles() {
    const carrier = this.possession;
    if (!carrier) return;
    for (const p of this.players) {
      if (p.team === carrier.team || p.role === 'GK') continue;
      if (tryTackle(p, carrier, this.ball)) {
        this.possession = null;
        this.sound.kick(0.25);
        return; // satu tekel sukses per frame
      }
    }
  }

  onGoal(teamKey) {
    this.score[teamKey]++;
    this.lastScorer = teamKey;
    this.possession = null;
    this.state = 'goal';
    this.goalTimer = 2.8;
    this.crowd = 1;
    this.shake = 10;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    const x = teamKey === 'home' ? 1160 : 120;
    this.spawnConfetti(x);
    this.sound.horn();
    this.sound.cheer(2.4);
    const s = this.score;
    this.banner = {
      text: teamKey === 'home' ? 'GOOOL! GARUDA!' : 'GOL KOMODO!',
      sub: `GARUDA ${s.home} — ${s.away} KOMODO`,
      timer: 2.6,
    };
  }

  endMatch() {
    this.elapsed = MATCH_SECONDS;
    this.state = 'fulltime';
    this.possession = null;
    this.sound.whistle(3);
    const { home, away } = this.score;
    const result =
      home > away ? 'GARUDA MENANG!' : away > home ? 'KOMODO MENANG!' : 'HASIL IMBANG';
    this.banner = {
      text: 'FULL TIME',
      sub: `${result} — Garuda ${home} : ${away} Komodo`,
      timer: 999,
    };
  }

  spawnConfetti(x) {
    for (let i = 0; i < 90; i++) {
      this.confetti.push({
        x: x + (this.rng() - 0.5) * 120,
        y: 360 + (this.rng() - 0.5) * 120,
        vx: (this.rng() - 0.5) * 260,
        vy: -120 - this.rng() * 260,
        size: 4 + this.rng() * 5,
        life: 1.6 + this.rng() * 1.2,
        rot: this.rng() * Math.PI,
        vr: (this.rng() - 0.5) * 12,
        color: CONFETTI_COLORS[Math.floor(this.rng() * CONFETTI_COLORS.length)],
      });
    }
  }

  updateConfetti(dt) {
    for (const c of this.confetti) {
      c.life -= dt;
      c.vy += 520 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y <= 740);
  }

  // Di title/fulltime/kickoff, pemain bergoyang pelan di tempat.
  idleDrift(dt) {
    void dt;
    const t = performance.now() / 1000;
    for (const p of this.players) {
      p.x = p.homeX + Math.sin(t * 0.5 + p.number) * 6;
      p.y = p.homeY + Math.cos(t * 0.4 + p.number * 2) * 5;
    }
    if (this.possession) dribbleBall(this.ball, this.possession);
  }

  // Preset deterministik untuk screenshot: rng di-seed ulang supaya
  // konfeti dan posisi selalu sama dari seed yang sama.
  applyShotPreset(name, seed = 1) {
    this.rng = mulberry32(seed);
    this.confetti = [];
    this.banner = null;
    this.crowd = 0.35;
    if (name === 'start') {
      this.score = { home: 0, away: 0 };
      this.elapsed = 0;
      this.resetForKickoff('home');
      this.state = 'title';
    } else if (name === 'play') {
      this.score = { home: 1, away: 0 };
      this.elapsed = 62; // menit 63'
      this.resetForKickoff('home');
      this.state = 'play';
      this.crowd = 0.55;
      const fw = this.players.find((p) => p.team === 'home' && p.role === 'FW');
      fw.x = 1010;
      fw.y = 330;
      fw.faceX = 1;
      fw.faceY = 0.1;
      this.setControlled(fw);
      this.possession = fw;
      dribbleBall(this.ball, fw);
      const mf = this.players.find((p) => p.team === 'home' && p.role === 'MF');
      mf.x = 860;
      mf.y = 430;
      const df = this.players.find((p) => p.team === 'away' && p.role === 'DF');
      df.x = 1060;
      df.y = 300;
      const gk = this.players.find((p) => p.team === 'away' && p.role === 'GK');
      gk.x = 1168;
      gk.y = 340;
    } else if (name === 'goal') {
      this.score = { home: 2, away: 1 };
      this.elapsed = 77; // menit 78'
      this.resetForKickoff('home');
      this.state = 'goal';
      this.goalTimer = 2.2;
      this.lastScorer = 'home';
      this.possession = null;
      this.crowd = 1;
      this.ball.x = 1182;
      this.ball.y = 370; // di dalam jaring kanan
      this.spawnConfetti(1160);
      this.banner = { text: 'GOOOL! GARUDA!', sub: 'GARUDA 2 — 1 KOMODO', timer: 2.2 };
    } else if (name === 'end') {
      this.score = { home: 3, away: 2 };
      this.elapsed = 90;
      this.resetForKickoff('home');
      this.state = 'fulltime';
      this.possession = null;
      this.banner = { text: 'FULL TIME', sub: 'GARUDA MENANG! — Garuda 3 : 2 Komodo', timer: 999 };
    } else {
      this.resetForKickoff('home');
      this.state = 'title';
    }
  }
}
