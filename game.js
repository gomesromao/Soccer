const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const timerEl = document.getElementById("timer");

const field = {
  x: 40,
  y: 40,
  w: canvas.width - 80,
  h: canvas.height - 80,
  goalW: 20,
  goalH: 140,
};

const keys = new Set();
window.addEventListener("keydown", (e) => keys.add(e.key.toLowerCase()));
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

const makePlayer = (x, y, team) => ({
  x,
  y,
  vx: 0,
  vy: 0,
  w: 28,
  h: 34,
  speed: 2.6,
  sprint: 1.65,
  team,
  cooldown: 0,
});

const state = {
  player: makePlayer(field.x + field.w * 0.25, field.y + field.h / 2, "blue"),
  cpu: makePlayer(field.x + field.w * 0.75, field.y + field.h / 2, "red"),
  ball: {
    x: field.x + field.w / 2,
    y: field.y + field.h / 2,
    vx: 0,
    vy: 0,
    r: 8,
  },
  score: { blue: 0, red: 0 },
  time: 90,
  lastTick: performance.now(),
  over: false,
};

function resetKickoff(scoringTeam) {
  state.player.x = field.x + field.w * 0.25;
  state.player.y = field.y + field.h / 2;
  state.cpu.x = field.x + field.w * 0.75;
  state.cpu.y = field.y + field.h / 2;

  state.ball.x = field.x + field.w / 2;
  state.ball.y = field.y + field.h / 2;
  state.ball.vx = scoringTeam === "blue" ? -2.4 : 2.4;
  state.ball.vy = Math.random() * 2 - 1;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function ballRect() {
  return {
    x: state.ball.x - state.ball.r,
    y: state.ball.y - state.ball.r,
    w: state.ball.r * 2,
    h: state.ball.r * 2,
  };
}

function kick(from, power, loft = 0) {
  const dx = state.ball.x - (from.x + from.w / 2);
  const dy = state.ball.y - (from.y + from.h / 2);
  const len = Math.hypot(dx, dy) || 1;
  state.ball.vx = (dx / len) * power + loft;
  state.ball.vy = (dy / len) * power;
}

function updatePlayer() {
  const p = state.player;
  const speed = keys.has("shift") ? p.speed * p.sprint : p.speed;

  p.vx = 0;
  p.vy = 0;

  if (keys.has("arrowleft")) p.vx = -speed;
  if (keys.has("arrowright")) p.vx = speed;
  if (keys.has("arrowup")) p.vy = -speed;
  if (keys.has("arrowdown")) p.vy = speed;

  p.x = clamp(p.x + p.vx, field.x, field.x + field.w - p.w);
  p.y = clamp(p.y + p.vy, field.y, field.y + field.h - p.h);

  if (p.cooldown > 0) p.cooldown -= 1;

  if (rectsOverlap(p, ballRect()) && p.cooldown <= 0) {
    if (keys.has("z")) {
      kick(p, 7.7, p.team === "blue" ? 2 : -2);
      p.cooldown = 22;
    } else if (keys.has("x")) {
      kick(p, 5.4);
      p.cooldown = 14;
    }
  }
}

function updateCpu() {
  const c = state.cpu;
  const targetX = state.ball.x - c.w / 2;
  const targetY = state.ball.y - c.h / 2;
  c.vx = clamp(targetX - c.x, -2.7, 2.7);
  c.vy = clamp(targetY - c.y, -2.5, 2.5);

  c.x = clamp(c.x + c.vx, field.x, field.x + field.w - c.w);
  c.y = clamp(c.y + c.vy, field.y, field.y + field.h - c.h);

  if (c.cooldown > 0) c.cooldown -= 1;
  if (rectsOverlap(c, ballRect()) && c.cooldown <= 0) {
    const shoot = Math.random() < 0.4;
    if (shoot) {
      state.ball.vx = -7.2;
      state.ball.vy = (Math.random() - 0.5) * 4;
      c.cooldown = 26;
    } else {
      state.ball.vx = -4.8;
      state.ball.vy = (Math.random() - 0.5) * 2;
      c.cooldown = 16;
    }
  }
}

function updateBall() {
  const b = state.ball;
  b.x += b.vx;
  b.y += b.vy;

  b.vx *= 0.985;
  b.vy *= 0.985;

  if (b.y - b.r <= field.y || b.y + b.r >= field.y + field.h) {
    b.vy *= -0.95;
    b.y = clamp(b.y, field.y + b.r, field.y + field.h - b.r);
  }

  const inGoalMouth = b.y > field.y + field.h / 2 - field.goalH / 2 && b.y < field.y + field.h / 2 + field.goalH / 2;

  if (b.x - b.r <= field.x) {
    if (inGoalMouth) {
      state.score.red += 1;
      resetKickoff("red");
      return;
    }
    b.vx *= -0.95;
    b.x = field.x + b.r;
  }

  if (b.x + b.r >= field.x + field.w) {
    if (inGoalMouth) {
      state.score.blue += 1;
      resetKickoff("blue");
      return;
    }
    b.vx *= -0.95;
    b.x = field.x + field.w - b.r;
  }

  [state.player, state.cpu].forEach((pl) => {
    if (rectsOverlap(pl, ballRect())) {
      const dx = b.x - (pl.x + pl.w / 2);
      const dy = b.y - (pl.y + pl.h / 2);
      const len = Math.hypot(dx, dy) || 1;
      b.vx += (dx / len) * 0.42;
      b.vy += (dy / len) * 0.42;
    }
  });
}

function drawField() {
  ctx.fillStyle = "#2d944d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#328f4b";
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(field.x + i * (field.w / 6), field.y, field.w / 12, field.h);
  }

  ctx.strokeStyle = "#dff5df";
  ctx.lineWidth = 4;
  ctx.strokeRect(field.x, field.y, field.w, field.h);

  ctx.beginPath();
  ctx.moveTo(field.x + field.w / 2, field.y);
  ctx.lineTo(field.x + field.w / 2, field.y + field.h);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(field.x + field.w / 2, field.y + field.h / 2, 60, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeRect(field.x - field.goalW, field.y + field.h / 2 - field.goalH / 2, field.goalW, field.goalH);
  ctx.strokeRect(field.x + field.w, field.y + field.h / 2 - field.goalH / 2, field.goalW, field.goalH);
}

function drawPixelPlayer(p) {
  const color = p.team === "blue" ? "#2e63ff" : "#e84747";
  const skin = "#ffd8a8";

  ctx.fillStyle = color;
  ctx.fillRect(p.x + 8, p.y + 10, 12, 18);
  ctx.fillStyle = skin;
  ctx.fillRect(p.x + 9, p.y + 4, 10, 8);
  ctx.fillStyle = "#111";
  ctx.fillRect(p.x + 6, p.y + 28, 6, 6);
  ctx.fillRect(p.x + 16, p.y + 28, 6, 6);
}

function drawBall() {
  const b = state.ball;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#242424";
  ctx.fillRect(b.x - 2, b.y - 2, 4, 4);
}

function updateHud() {
  scoreEl.textContent = `AZUL ${state.score.blue} x ${state.score.red} VERMELHO`;
  timerEl.textContent = `Tempo: ${Math.max(0, Math.ceil(state.time))}`;
}

function tick(now) {
  const dt = Math.min((now - state.lastTick) / 1000, 0.033);
  state.lastTick = now;

  if (!state.over) {
    state.time -= dt;
    if (state.time <= 0) {
      state.time = 0;
      state.over = true;
    }

    updatePlayer();
    updateCpu();
    updateBall();
  }

  drawField();
  drawPixelPlayer(state.player);
  drawPixelPlayer(state.cpu);
  drawBall();

  if (state.over) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffd447";
    ctx.font = "28px 'Courier New', monospace";
    ctx.fillText("FIM DE JOGO", canvas.width / 2 - 95, canvas.height / 2 - 10);
    ctx.fillStyle = "#fff";
    ctx.font = "20px 'Courier New', monospace";
    ctx.fillText(scoreEl.textContent, canvas.width / 2 - 130, canvas.height / 2 + 28);
  }

  updateHud();
  requestAnimationFrame(tick);
}

updateHud();
requestAnimationFrame(tick);
