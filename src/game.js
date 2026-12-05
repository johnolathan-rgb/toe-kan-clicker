const P = window.ToekanProgression;
const Store = window.ToekanSaveStore.create({
  getItem: key => localStorage.getItem(key),
  setItem: (key, val) => localStorage.setItem(key, val),
  removeItem: key => localStorage.removeItem(key)
});

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W, H;
let canvasDpr = 1;

function resize() {
  canvasDpr = Math.max(1, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * canvasDpr);
  canvas.height = Math.round(H * canvasDpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
}
resize();
window.addEventListener('resize', function() {
  resize();
  scheduleFarmBranchUpdate();
});

// ---- State ----
let totalTokens = 0;
let tokensInWindow = 0;
let compressionTimer = 0;
const COMPRESSION_INTERVAL = 30000; // 30 seconds
const MAX_TOKENS = 200000;
let autoBurstTimer = 0;

// Visual effect caps protect frame rate during rapid input.
const MAX_FIREWORKS = 12;
const MAX_BURST_PARTICLES = 120;
const MAX_SCREEN_EFFECTS = 40;
const MAX_COMPRESSION_WAVES = 2;
const HIGH_LOAD_EFFECT_THRESHOLD = 0.8;
const COMBO_CLICK_WINDOW_MS = 900;
const COMBO_RESET_MS = 1200;
const SHEEP_COMBO_BONUS_MS = 120;
const MAX_SHEEP_COMBO_BONUS_MS = 900;

function visualLoadFactor() {
  return Math.max(
    fireworks.length / MAX_FIREWORKS,
    burstParticles.length / MAX_BURST_PARTICLES,
    screenEffects.length / MAX_SCREEN_EFFECTS,
    compressions.length / MAX_COMPRESSION_WAVES
  );
}

function canSpawnBurstParticles() {
  return burstParticles.length < MAX_BURST_PARTICLES;
}

function canSpawnScreenEffect() {
  return screenEffects.length < MAX_SCREEN_EFFECTS;
}

function canLaunchFirework() {
  return fireworks.length < MAX_FIREWORKS;
}

function canSpawnCompressionWave() {
  return compressions.length < MAX_COMPRESSION_WAVES;
}

// Sample "tokens" to spray from explosions
const SAMPLE_TOKENS = [
  "def ", "return ", "import ", "class ", "async ", "await ",
  "function", "const ", "let ", "var ", "=>", "if (", "else ",
  "for (", "while ", "try ", "catch ", "throw ", "new ",
  "this.", "self.", "None", "True", "False", "null",
  "print(", "len(", "range(", "enumerate(", "zip(",
  "{", "}", "[", "]", "(", ")", ":", ";", ",",
  "==", "!=", ">=", "<=", "&&", "||", "+", "-", "*", "/",
  "// TODO", "# FIXME", "/* ... */", '"""', "'''",
  "model", "prompt", "context", "agent", "tool",
  "search", "execute", "delegate", "compress", "memory",
  "token", "window", "epoch", "loss", "gradient",
  "🦊", "❄️", "🔥", "⚡", "🌊", "🎯", "🧠", "💎"
];

// ---- Particle Classes ----

class Particle {
  constructor(x, y, color, speed, angle, life, size, gravity = 0.04) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.life = life;
    this.maxLife = life;
    this.size = size;
    this.gravity = gravity;
    this.prevX = x;
    this.prevY = y;
    this.alive = true;
  }
  update() {
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx *= 0.99;
    this.vy += this.gravity;
    this.vy *= 0.99;
    this.x += this.vx;
    this.y += this.vy;
    this.life--;
    if (this.life <= 0) this.alive = false;
  }
  draw() {
    const alpha = Math.pow(this.life / this.maxLife, 0.5);
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    const radius = Math.max(0.5, this.size * (this.life / this.maxLife));
    ctx.beginPath();
    ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

class FloatingText {
  constructor(x, y, text, color, fontSize = 18, life = 60, vx = 0, vy = -0.9) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.fontSize = fontSize;
    this.life = life;
    this.maxLife = life;
    this.vx = vx;
    this.vy = vy;
    this.age = 0;
    this.alive = true;
  }
  update() {
    this.age++;
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.035;
    this.life--;
    if (this.life <= 0) this.alive = false;
  }
  draw() {
    const alpha = this.life / this.maxLife;
    if (alpha <= 0) return;
    const glowStrength = this.fontSize >= 28 ? 2 : 0;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${this.fontSize}px Courier New`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const progress = 1 - alpha;
    const snap = 1 + Math.sin(Math.min(1, progress) * Math.PI) * 0.1;
    ctx.translate(this.x, this.y);
    ctx.scale(snap, snap);
    ctx.lineWidth = this.fontSize >= 28 ? 1.5 : 1;
    ctx.strokeStyle = 'rgba(3,8,18,0.96)';
    ctx.shadowColor = this.color;
    ctx.shadowBlur = glowStrength;
    ctx.strokeText(this.text, 0, 0);
    ctx.shadowBlur = 0;
    ctx.fillStyle = this.fontSize >= 28 ? '#ffffff' : '#fff6b0';
    ctx.fillText(this.text, 0, 0);
    ctx.restore();
  }
}

class ClickRipple {
  constructor(x, y, color, life = 24) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.life = life;
    this.maxLife = life;
    this.alive = true;
  }
  update() {
    this.life--;
    if (this.life <= 0) this.alive = false;
  }
  draw() {
    const alpha = Math.max(0, this.life / this.maxLife);
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 8 + (1 - alpha) * 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function isHeavyVisualLoad() {
  return visualLoadFactor() >= HIGH_LOAD_EFFECT_THRESHOLD;
}

class LowCostPulse {
  constructor(x, y, color, life = 28) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.life = life;
    this.maxLife = life;
    this.alive = true;
  }
  update() {
    this.life--;
    if (this.life <= 0) this.alive = false;
  }
  draw() {
    const alpha = Math.max(0, this.life / this.maxLife);
    if (alpha <= 0) return;
    const radius = 10 + (1 - alpha) * 10;
    ctx.save();
    ctx.globalAlpha = alpha * 0.8;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

class Firework {
  constructor(targetX, targetY) {
    this.x = targetX;
    this.y = H + 10;
    this.targetY = targetY;
    this.speed = 6 + Math.random() * 4;
    this.angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.15;
    this.color = randomColor();
    this.alive = true;
    this.trail = [];
    this.exploded = false;
    this.particles = [];
    this.tokenCount = Math.floor(150 + Math.random() * 250);
    this.spawnTokens();
  }
  update() {
    if (!this.exploded) {
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 15) this.trail.shift();
      this.vx = Math.cos(this.angle) * this.speed;
      this.vy = Math.sin(this.angle) * this.speed;
      this.x += this.vx;
      this.y += this.vy;
      this.speed *= 1.02;
      if (this.y <= this.targetY) {
        this.explode();
      }
    }
    this.particles.forEach(p => p.update());
    this.particles = this.particles.filter(p => p.alive);
    if (this.exploded && this.particles.length === 0) this.alive = false;
  }
  explode() {
    this.exploded = true;
    const count = 40 + Math.floor(Math.random() * 40);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const speed = 1.5 + Math.random() * 4;
      const life = 60 + Math.random() * 80;
      const size = 1.5 + Math.random() * 2;
      this.particles.push(new Particle(this.x, this.y, this.color, speed, angle, life, size));
    }
    // Inner sparkle ring
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 1.5;
      const life = 30 + Math.random() * 30;
      this.particles.push(new Particle(this.x, this.y, 'rgba(255,255,255,1)', speed, angle, life, 1, 0.01));
    }
    totalTokens += this.tokenCount;
    tokensInWindow += this.tokenCount;
  }
  draw() {
    // Rocket trail
    if (!this.exploded) {
      for (let i = 0; i < this.trail.length; i++) {
        const t = this.trail[i];
        const alpha = i / this.trail.length;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 2 * alpha, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,200,100,${alpha * 0.6})`;
        ctx.fill();
      }
      // Rocket head
      ctx.beginPath();
      ctx.arc(this.x, this.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
    this.particles.forEach(p => p.draw());
  }
  spawnTokens() {
    if (!canSpawnScreenEffect()) return;
    const highLoad = visualLoadFactor() >= HIGH_LOAD_EFFECT_THRESHOLD;
    const baseCount = Math.min(8, Math.floor(this.tokenCount / 30));
    const n = highLoad ? Math.min(2, baseCount) : baseCount;
    for (let i = 0; i < n; i++) {
      const text = SAMPLE_TOKENS[Math.floor(Math.random() * SAMPLE_TOKENS.length)];
      const x = this.x + (Math.random() - 0.5) * 200;
      const y = this.y + (Math.random() - 0.5) * 100;
      const vx = (Math.random() - 0.5) * 0.4;
      const vy = -0.1 - Math.random() * 0.2;
      const size = 10 + Math.random() * 6;
      const life = 60 + Math.random() * 40;
      screenEffects.push(new FloatingText(x, y, text, getTokenColor(), size, life, vx, vy));
      if (!canSpawnScreenEffect()) break;
    }
  }
}

class CompressionWave {
  constructor(y) {
    this.y = y;
    this.life = 120;
    this.maxLife = 120;
    this.alive = true;
    this.particles = [];
    // Spawn compressed summary sparks across the width
    for (let i = 0; i < 60; i++) {
      const x = Math.random() * W;
      const speed = 0.3 + Math.random() * 0.8;
      const angle = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      this.particles.push(new Particle(x, y,
        'rgba(100,255,180,1)', speed, angle, 80 + Math.random() * 40, 1.5, -0.02));
    }
    tokensInWindow = Math.floor(tokensInWindow * 0.3); // compress ~70%
    var th = THEMES[currentTheme];
  }
  update() {
    this.life--;
    if (this.life <= 0) this.alive = false;
    this.particles.forEach(p => p.update());
    this.particles = this.particles.filter(p => p.alive);
  }
  draw() {
    const alpha = this.life / this.maxLife;
    const th = THEMES[currentTheme];
    // Glow line
    ctx.strokeStyle = th.compressLine.replace('0.3)', (alpha * 0.3) + ')');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, this.y);
    ctx.lineTo(W, this.y);
    ctx.stroke();
    this.particles.forEach(p => p.draw());
  }
}

// ---- Themes ----
const THEMES = {
  midnight: {
    name: "Midnight",
    bg: "#0a0a1a",
    text: "rgba(255,255,255,0.6)",
    textBright: "#7eb8ff",
    tokenColor: "rgba(126,184,255,0.4)",
    compressGrad: "linear-gradient(90deg,#ff6b6b,#ffd93d,#6bcb77)",
    compressLine: "rgba(100,255,180,0.3)",
    particleColors: [
      'rgba(255,100,100,1)','rgba(255,180,50,1)','rgba(255,255,100,1)',
      'rgba(100,255,150,1)','rgba(100,180,255,1)','rgba(180,100,255,1)',
      'rgba(255,100,200,1)','rgba(100,255,255,1)'
    ]
  },
  ember: {
    name: "Ember",
    bg: "#1a0808",
    text: "rgba(255,220,200,0.6)",
    textBright: "#ff9966",
    tokenColor: "rgba(255,150,100,0.4)",
    compressGrad: "linear-gradient(90deg,#ff4444,#ff8800,#ffcc00)",
    compressLine: "rgba(255,120,50,0.3)",
    particleColors: [
      'rgba(255,60,30,1)','rgba(255,120,20,1)','rgba(255,180,50,1)',
      'rgba(255,220,80,1)','rgba(255,80,80,1)','rgba(200,40,40,1)',
      'rgba(255,160,100,1)','rgba(255,200,60,1)'
    ]
  },
  ocean: {
    name: "Ocean",
    bg: "#040d1a",
    text: "rgba(200,230,255,0.6)",
    textBright: "#4db8ff",
    tokenColor: "rgba(100,200,255,0.4)",
    compressGrad: "linear-gradient(90deg,#0066cc,#00aaff,#00ffcc)",
    compressLine: "rgba(0,200,200,0.3)",
    particleColors: [
      'rgba(0,100,255,1)','rgba(0,180,255,1)','rgba(0,255,200,1)',
      'rgba(100,200,255,1)','rgba(50,50,200,1)','rgba(0,255,255,1)',
      'rgba(100,100,255,1)','rgba(0,220,180,1)'
    ]
  },
  neon: {
    name: "Neon",
    bg: "#050510",
    text: "rgba(255,255,255,0.5)",
    textBright: "#ff00ff",
    tokenColor: "rgba(255,0,200,0.4)",
    compressGrad: "linear-gradient(90deg,#ff00ff,#00ffff,#ffff00)",
    compressLine: "rgba(0,255,255,0.3)",
    particleColors: [
      'rgba(255,0,255,1)','rgba(0,255,255,1)','rgba(255,255,0,1)',
      'rgba(255,0,128,1)','rgba(0,255,128,1)','rgba(128,0,255,1)',
      'rgba(255,128,255,1)','rgba(0,128,255,1)'
    ]
  },
  aurora: {
    name: "Aurora",
    bg: "#060d08",
    text: "rgba(200,255,210,0.6)",
    textBright: "#66ff99",
    tokenColor: "rgba(100,255,150,0.4)",
    compressGrad: "linear-gradient(90deg,#00ff66,#66ffcc,#aaffee)",
    compressLine: "rgba(0,255,128,0.3)",
    particleColors: [
      'rgba(0,255,100,1)','rgba(100,255,60,1)','rgba(180,255,0,1)',
      'rgba(0,200,150,1)','rgba(80,255,200,1)','rgba(0,255,255,1)',
      'rgba(100,200,255,1)','rgba(150,255,100,1)'
    ]
  },
  cosmic: {
    name: "Cosmic",
    bg: "#0d0518",
    text: "rgba(230,210,255,0.6)",
    textBright: "#cc88ff",
    tokenColor: "rgba(180,120,255,0.4)",
    compressGrad: "linear-gradient(90deg,#8800ff,#cc44ff,#ff88ff)",
    compressLine: "rgba(150,50,255,0.3)",
    particleColors: [
      'rgba(150,50,255,1)','rgba(200,100,255,1)','rgba(255,150,255,1)',
      'rgba(100,0,255,1)','rgba(200,50,200,1)','rgba(255,100,200,1)',
      'rgba(120,100,255,1)','rgba(255,200,100,1)'
    ]
  }
};

let currentTheme = 'midnight';

function applyTheme(t) {
  const th = THEMES[t];
  currentTheme = t;
  document.body.style.setProperty('--world-sky', th.bg);
  document.getElementById('info').style.color = th.text;
  document.getElementById('info').querySelector('span').style.color = th.textBright;
  document.getElementById('compress-bar').style.background = th.compressGrad;
  document.getElementById('compress-label').style.color = th.text;
  document.getElementById('theme-name').textContent = th.name;
  // Update buttons
  document.querySelectorAll('#theme-switcher button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.theme === t);
  });
}

// Build theme switcher UI
const switcher = document.getElementById('theme-switcher');
Object.entries(THEMES).forEach(([key, th]) => {
  const btn = document.createElement('button');
  btn.dataset.theme = key;
  btn.title = th.name;
  btn.style.borderColor = th.particleColors[0].replace('1)', '0.5)');
  btn.style.boxShadow = `0 0 6px ${th.particleColors[0].replace('1)', '0.3)')}`;
  btn.textContent = '●';
  btn.addEventListener('click', () => applyTheme(key));
  switcher.appendChild(btn);
});

applyTheme('midnight');

// Patch randomColor to use theme
function randomColor() {
  const c = THEMES[currentTheme].particleColors;
  return c[Math.floor(Math.random() * c.length)];
}

// Patch token color
function getTokenColor() { return THEMES[currentTheme].tokenColor; }

// ---- Main Loop ----

const fireworks = [];
const compressions = [];
const burstParticles = [];
const screenEffects = [];
var combo = {
  count: 0,
  best: 0,
  lastClickAt: 0,
  expiresAt: 0,
  lastMilestone: 0
};
let lastTime = 0;
let lastAutoBurst = 0;
let lastCompression = 0;

function launchFirework(targetX, targetY) {
  // Fireworks are the last visual effect to be skipped under heavy load.
  if (!canLaunchFirework()) return;
  fireworks.push(new Firework(targetX, targetY));
}

function getComboMultiplier(count) {
  if (count >= 50) return 1.35;
  if (count >= 25) return 1.20;
  if (count >= 10) return 1.10;
  if (count >= 5) return 1.05;
  return 1;
}

function getComboColor(count) {
  if (count >= 50) return '#ffd93d';
  if (count >= 25) return '#ff6bcb';
  if (count >= 10) return '#64ffb4';
  if (count >= 5) return '#2fb8ff';
  return THEMES[currentTheme].textBright;
}

function getComboMilestoneLabel(count) {
  if (count === 5) return 'Nice!';
  if (count === 10) return 'Great!';
  if (count === 25) return 'Amazing!';
  if (count === 50) return 'Legendary!';
  return '';
}

function getComboDisplayLabel(count) {
  if (count >= 50) return 'Legendary!';
  if (count >= 25) return 'Amazing!';
  if (count >= 10) return 'Great!';
  if (count >= 5) return 'Nice!';
  return '';
}

function getComboResetMs() {
  var sheep = save && save.farms ? (save.farms.sheep || 0) : 0;
  return COMBO_RESET_MS + Math.min(MAX_SHEEP_COMBO_BONUS_MS, sheep * SHEEP_COMBO_BONUS_MS);
}

function updateComboForClick(now) {
  if (combo.lastClickAt && now - combo.lastClickAt <= COMBO_CLICK_WINDOW_MS) {
    combo.count++;
  } else {
    combo.count = 1;
    combo.lastMilestone = 0;
  }
  combo.best = Math.max(combo.best, combo.count);
  combo.lastClickAt = now;
  combo.expiresAt = now + getComboResetMs();
  return combo.count;
}

function triggerComboMilestone(x, y, label) {
  const comboColor = getComboColor(combo.count);
  showToast(label);
  if (canSpawnScreenEffect()) {
    screenEffects.push(new LowCostPulse(x, y, comboColor, 38));
  }
  if (canSpawnScreenEffect()) {
    screenEffects.push(new FloatingText(x, Math.max(70, y - 34), label, comboColor, 34, 56, 0, -1.05));
  }
  if (!isHeavyVisualLoad() && canLaunchFirework()) {
    launchFirework(W / 2, Math.max(80, y - 60));
  }
}

function updateComboMeter(now) {
  if (combo.count > 0 && now > combo.expiresAt) {
    combo.count = 0;
    combo.lastMilestone = 0;
  }

  const meter = document.getElementById('combo-meter');
  if (!meter) return;
  const text = document.getElementById('combo-text');
  const fill = document.getElementById('combo-fill');
  const label = getComboDisplayLabel(combo.count);
  const remaining = combo.count > 0 ? Math.max(0, combo.expiresAt - now) : 0;
  const pct = Math.min(100, Math.max(0, (remaining / getComboResetMs()) * 100));
  const mult = getComboMultiplier(combo.count);

  if (text) {
    text.textContent = combo.count > 0
      ? `Combo: x${combo.count}${label ? ' ' + label : ''} (${mult.toFixed(2)}x)`
      : `Combo: x0 · Best x${combo.best}`;
    text.style.color = 'rgba(255,255,255,0.85)';
  }
  if (fill) {
    fill.style.width = pct + '%';
    fill.style.background = combo.count > 0 ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.35)';
    fill.style.boxShadow = 'none';
  }
}

function triggerClickShake() {
  document.body.classList.remove('click-shake');
  void document.body.offsetWidth;
  document.body.classList.add('click-shake');
}

function pulseComboMeter() {
  const meter = document.getElementById('combo-meter');
  if (!meter) return;
  meter.classList.remove('combo-pulse');
  void meter.offsetWidth;
  meter.classList.add('combo-pulse');
}

function flashStat(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('stat-flash');
  void el.offsetWidth;
  el.classList.add('stat-flash');
}

var saveTimer = null;
var farmDrawQueued = false;
var farmAnimalAnim = null;
const MAX_FARM_ANIMALS = 12;
var farmLandscapeState = '';
var lastClickFloat = null;
var lastClickFloatAt = 0;
var lastClickClearTimer = null;
const CLICK_FLOAT_MIN_LIFE = 56;
const CLICK_FLOAT_REUSE_MS = 100;
const LAST_CLICK_VISIBLE_MS = 2000;

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(function() {
    saveTimer = null;
    saveGame();
  }, 750);
}

function scheduleFarmDraw() {
  if (farmDrawQueued) return;
  farmDrawQueued = true;
  requestAnimationFrame(function() {
    farmDrawQueued = false;
    drawFarm();
  });
}

function getActiveGameLevelFor(key) {
  return GAME_LEVELS.find(level => level.key === key) || GAME_LEVELS[0];
}
function getActiveGameLevel() { return getActiveGameLevelFor(activeLevelKey); }

function isGameLevelUnlocked(level) {
  return getPlayerLevel() >= level.minLevel;
}

function selectGameLevel(key) {
  var level = GAME_LEVELS.find(function(item) { return item.key === key; });
  if (!level || !isGameLevelUnlocked(level)) return;
  activeLevelKey = level.key;
  save.activeLevelKey = level.key;
  applyTheme(level.theme);
  renderLevelList();
  updateHUD();
  scheduleSave();
  showToast('Level: ' + level.name);
}

function renderLevelList() {
  var list = document.getElementById('level-list');
  if (!list) return;
  list.innerHTML = '';
  GAME_LEVELS.forEach(function(level) {
    var unlocked = isGameLevelUnlocked(level);
    var card = document.createElement('button');
    card.type = 'button';
    card.disabled = !unlocked;
    card.setAttribute('aria-pressed', String(level.key === activeLevelKey));
    card.className = 'level-card' + (unlocked ? '' : ' locked') + (level.key === activeLevelKey ? ' active' : '');
    card.innerHTML = '<div class="level-name">' + level.name + '</div>' +
      '<div class="level-need">' + (unlocked ? 'Unlocked' : 'Unlocks at Level ' + level.minLevel) + '</div>' +
      '<div class="level-bonus">' + level.desc + '</div>';
    if (unlocked) card.addEventListener('click', function() { selectGameLevel(level.key); });
    list.appendChild(card);
  });
}

function getHudBlurEnabled() {
  try {
    return localStorage.getItem('toekan_hud_blur') !== 'false';
  } catch(e) {
    return true;
  }
}

function applyHudBlurPreference() {
  var enabled = getHudBlurEnabled();
  var hud = document.getElementById('hud');
  var btn = document.getElementById('hud-blur-toggle');
  if (hud) {
    hud.classList.toggle('hud-blur-on', enabled);
    hud.classList.toggle('hud-blur-off', !enabled);
  }
  if (btn) btn.textContent = enabled ? 'Blur: ON' : 'Blur: OFF';
}

function toggleHudBlur() {
  var next = !getHudBlurEnabled();
  try {
    localStorage.setItem('toekan_hud_blur', next ? 'true' : 'false');
  } catch(e) {
    console.warn('HUD blur preference failed', e);
  }
  applyHudBlurPreference();
}

function showHomeScreen() {
  if (gameStarted) {
    tickIncome();
    saveGame();
  }
  gameStarted = false;
  document.getElementById('night-game')?.setAttribute('inert','');
  var home = document.getElementById('home-screen');
  if (home) home.classList.remove('hidden');
  renderLevelList();
  refreshStartScreen();
}

function startGame() {
  if (!currentSlot) {
    showHomeScreen();
    return;
  }
  gameStarted = true;
  document.getElementById('night-game')?.removeAttribute('inert');
  var home = document.getElementById('home-screen');
  if (home) home.classList.add('hidden');
  renderLevelList();
  updateHUD();
  document.getElementById('gather')?.focus({preventScroll:true});
  showToast('Started');
}

function saveNow(showSavedToast = true) {
  if (!currentSlot) {
    if (showSavedToast) showToast('Choose a save slot first');
    showHomeScreen();
    return;
  }
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  tickIncome();
  const result = saveGame();
  if (showSavedToast && result) showToast('Saved');
  return result;
}

function quitGame() {
  if (gameStarted && currentSlot) { tickIncome(); if (!saveGame()) { showToast('Save failed. The game is still open.'); return; } }
  showToast('Quit');
  if (window.ToekanShell && typeof window.ToekanShell.quit === 'function') {
    window.ToekanShell.quit();
    return;
  }
  showHomeScreen();
}

function updateLastClickHUD(gain, comboCount) {
  var lastGain = document.getElementById("last-click-gain");
  if (!lastGain) return;
  lastGain.textContent = "Last click: +" + fmt(gain);
  lastGain.style.color = 'rgba(255,255,255,0.88)';
  if (lastClickClearTimer) clearTimeout(lastClickClearTimer);
  lastClickClearTimer = setTimeout(function() {
    lastGain.textContent = "Last click: +" + fmt(gain);
  }, LAST_CLICK_VISIBLE_MS);
}

function getFarmBuildingState(key, owned) {
  if (key === 'chicken') {
    if (owned <= 0) return '🌱 Empty Plot';
    if (owned === 1) return '🐔 Coop + 🐣 x1';
    if (owned === 2) return '🐔 Coop + 🐣🐣';
    return '🐔 Coop + 🐣🐣🐣';
  }
  return owned > 0 ? 'Owned x' + owned : 'Empty';
}

function getFarmNodeEmoji(key, owned) {
  if (key === 'chicken') {
    if (owned <= 0) return '🌱';
    return '🐔';
  }
  var farm = FARMS.find(function(f) { return f.key === key; });
  return farm ? farm.emoji : '🌱';
}

function pctText(value) {
  return Math.round(value * 100) + '%';
}

function getFarmBonusText(f) {
  var key = f && f.key;
  if (key === 'cow') return 'Bonus: +' + pctText(COW_PER_SEC_BONUS) + ' per sec';
  if (key === 'pig') return 'Bonus: +' + pctText(PIG_CLICK_BONUS) + ' click power';
  if (key === 'sheep') return 'Bonus: +' + SHEEP_COMBO_BONUS_MS + 'ms combo time';
  if (key === 'dog') return 'Bonus: +' + pctText(DOG_CRIT_CHANCE) + ' critical click chance';
  if (key === 'horse') return 'Bonus: +' + pctText(HORSE_SPEED_BONUS) + ' animal speed';
  if (key === 'ranch') return 'Bonus: +' + pctText(RANCH_PER_SEC_BONUS) + ' per sec, saddle animals';
  if (key === 'barn') return 'Bonus: +' + pctText(BARN_PER_SEC_BONUS) + ' per sec';
  return 'Bonus: +' + fmt(f.clickGain) + ' base farm power';
}

function getFarmShortBonusText(f) {
  var key = f && f.key;
  if (key === 'cow') return '+' + pctText(COW_PER_SEC_BONUS) + ' per sec';
  if (key === 'pig') return '+' + pctText(PIG_CLICK_BONUS) + ' click power';
  if (key === 'sheep') return '+' + SHEEP_COMBO_BONUS_MS + 'ms combo';
  if (key === 'dog') return '+' + pctText(DOG_CRIT_CHANCE) + ' crit chance';
  if (key === 'horse') return '+' + pctText(HORSE_SPEED_BONUS) + ' animal speed';
  if (key === 'ranch') return '+' + pctText(RANCH_PER_SEC_BONUS) + ' per sec';
  if (key === 'barn') return '+' + pctText(BARN_PER_SEC_BONUS) + ' per sec';
  return '+' + fmt(f.clickGain) + ' farm power';
}

function closeFarmTooltip() {
  var tt = document.getElementById('farm-tooltip');
  if (tt) tt.classList.remove('show');
}

function withFarmTooltipButtonLock(tt, fn) {
  if (!tt) return fn();
  var buttons = Array.prototype.slice.call(tt.querySelectorAll('[data-buy-farm],[data-buy-max]'));
  var previousStates = buttons.map(function(button) {
    return { button: button, disabled: button.disabled };
  });
  buttons.forEach(function(button) {
    button.disabled = true;
  });
  try {
    return fn();
  } finally {
    setTimeout(function() {
      previousStates.forEach(function(state) {
        if (state.button && state.button.isConnected) state.button.disabled = state.disabled;
      });
    }, 300);
  }
}

function getMaxAffordableFarmPurchases(f, limit = Infinity) {
  if (!f) return 0;
  const owned = save.farms[f.key] || 0;
  let balance = save.toes, count = 0;
  while (count < limit && owned + count < 10000) {
    const cost = Math.floor(f.cost * Math.pow(1.15, owned + count));
    if (!Number.isFinite(cost) || balance < cost) break;
    balance -= cost;
    count++;
  }
  return count;
}

function openFarmTooltip(node, f, owned, cost) {
  var tt = document.getElementById('farm-tooltip');
  if (!tt) return;
  var buyIdx = FARMS.findIndex(function(x) { return x.key === f.key; });
  var maxAffordable = getMaxAffordableFarmPurchases(f);
  tt.innerHTML = '' +
    '<div class="tt-name">' + f.name + '</div>' +
    '<div class="tt-meta">Owned: ' + owned + '<br>Next upgrade: ' + fmt(cost) + '<br>' + getFarmBonusText(f) + '</div>' +
    '<div class="tt-actions"><button type="button" data-buy-farm="' + f.key + '">Buy</button><button type="button" data-buy-max="' + f.key + '"' + (maxAffordable > 0 ? '' : ' disabled') + '>Max</button><button type="button" class="tt-close">Close</button></div>';
  var panel = document.getElementById('farm-landscape');
  var rect = node.getBoundingClientRect();
  var host = panel.getBoundingClientRect();
  tt.style.left = Math.max(8, rect.left - host.left) + 'px';
  tt.style.top = Math.max(8, rect.top - host.top - 84) + 'px';
  tt.classList.add('show');
  var buyBtn = tt.querySelector('[data-buy-farm]');
  var maxBtn = tt.querySelector('[data-buy-max]');
  if (buyBtn) {
    buyBtn.onclick = function(e) {
      e.stopPropagation();
      e.preventDefault();
      if (buyBtn.disabled) return;
      withFarmTooltipButtonLock(tt, function() {
        buyBtn.classList.add('buy-flash');
        if (buyIdx < 0) return;
        var result = buyFarm(buyIdx);
        if (!result.ok) showToast(result.reason === 'locked' ? 'Locked' : 'Not enough toes');
      });
    };
  }
  if (maxBtn) {
    maxBtn.onclick = function(e) {
      e.stopPropagation();
      e.preventDefault();
      if (maxBtn.disabled) return;
      withFarmTooltipButtonLock(tt, function() {
        maxBtn.classList.add('buy-flash');
        if (buyIdx < 0) return;
        var result = buyFarm(buyIdx, { max: true });
        if (!result.ok) showToast(result.reason === 'locked' ? 'Locked' : 'Not enough toes');
      });
    };
  }
  var closeBtn = tt.querySelector('.tt-close');
  if (closeBtn) {
    closeBtn.onclick = function(e) {
      e.stopPropagation();
      e.preventDefault();
      closeFarmTooltip();
    };
  }
}

const CLICK_PALETTE = ['#ff4d4d','#ff9f1a','#ffe44d','#9cff57','#57e5ff','#4d8dff','#d857ff','#ffffff'];

function addOrRefreshClickFloat(x, y, gain, comboCount) {
  const now = performance.now();
  const text = '+' + fmt(gain);
  const milestoneBoost = comboCount >= 5 ? Math.min(4, comboCount * 0.15) : 0;
  const floatSize = comboCount >= 3 ? 30 + Math.min(comboCount, 50) * 0.35 : 28;
  const clickIndex = Math.max(0, (save.totalClicks || 0) - 1);
  const normalColor = CLICK_PALETTE[clickIndex % CLICK_PALETTE.length];
  const comboColor = comboCount >= 3 ? getComboColor(comboCount) : normalColor;
  if (lastClickFloat && lastClickFloat.alive && now - lastClickFloatAt < CLICK_FLOAT_REUSE_MS) {
    lastClickFloat.x = x;
    lastClickFloat.y = y;
    lastClickFloat.text = text;
    lastClickFloat.color = comboColor;
    lastClickFloat.fontSize = floatSize + milestoneBoost;
    lastClickFloat.life = CLICK_FLOAT_MIN_LIFE;
    lastClickFloat.maxLife = CLICK_FLOAT_MIN_LIFE;
    lastClickFloat.vx = (Math.random() - 0.5) * (comboCount >= 3 ? 0.3 : 0.18);
    lastClickFloat.vy = comboCount >= 3 ? -2.35 : -2.05;
    lastClickFloatAt = now;
    return;
  }
  if (!canSpawnScreenEffect()) return;
  lastClickFloat = new FloatingText(
    x,
    y,
    text,
    comboColor,
    floatSize + milestoneBoost,
    CLICK_FLOAT_MIN_LIFE,
    (Math.random() - 0.5) * (comboCount >= 3 ? 0.3 : 0.18),
    comboCount >= 3 ? -2.35 : -2.05
  );
  screenEffects.push(lastClickFloat);
  lastClickFloatAt = now;
}

function handleCanvasPointer(e) {
  if (!gameStarted) return;
  if (!e.isPrimary) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const now = performance.now();
  const comboCount = updateComboForClick(now);
  const comboMult = getComboMultiplier(comboCount);
  const critChance = Math.min(0.35, save.criticalClickChance || 0);
  const isCritical = critChance > 0 && Math.random() < critChance;
  const critMult = isCritical ? DOG_CRIT_MULTIPLIER : 1;
  const gain = save.toePerClick * save.mult * comboMult * getActiveGameLevel().bonus * critMult;
  P.earn(save, gain);
  save.totalClicks = Math.min(Number.MAX_SAFE_INTEGER, save.totalClicks + 1);
  let leveled = false;
  for (let i = 0; i < FARMS.length; i++) {
    const f = FARMS[i];
    const c = save.farms[f.key] || 0;
    if (c > 0) leveled = addFarmXP(f.key, Math.floor(f.clickGain * c * save.mult)) || leveled;
  }
  if (leveled) recalc();
  window.NightGarden?.playSpark();
  const col = THEMES[currentTheme].particleColors[Math.floor(Math.random() * 8)];
  const heavyLoad = isHeavyVisualLoad();
  if (!heavyLoad) {
    spawnBurst(x, y, col);
  }
  triggerClickShake();
  pulseComboMeter();
  if (canSpawnScreenEffect()) {
    screenEffects.push(new ClickRipple(x, y, isCritical ? '#ffd34d' : THEMES[currentTheme].textBright, 24));
  }
  addOrRefreshClickFloat(x, y, gain, comboCount);
  if (isCritical && canSpawnScreenEffect()) {
    screenEffects.push(new FloatingText(x, Math.max(64, y - 42), 'CRIT!', '#ffd34d', 24, 42, 0, -1.8));
  }
  if (heavyLoad) {
    if (canSpawnScreenEffect()) {
      // Low-cost fallback for heavy effect bursts: avoid expensive particles and multiple text objects.
      screenEffects.push(new LowCostPulse(x, y, THEMES[currentTheme].textBright, 28));
    }
  }
  const milestone = getComboMilestoneLabel(comboCount);
  if (milestone && comboCount > combo.lastMilestone) {
    combo.lastMilestone = comboCount;
    triggerComboMilestone(x, y, milestone);
  }
  if (canLaunchFirework()) {
    launchFirework(W / 2, y);
  }
  checkMilestones();
  checkAchievements();
  updateHUD();
  updateLastClickHUD(gain, comboCount);
  flashStat("toe-count");
  flashStat("last-click-gain");
  scheduleFarmDraw();
  scheduleSave();
  updateComboMeter(now);
}

canvas.addEventListener('pointerdown', handleCanvasPointer, { passive: false });

function triggerCompression() {
  if (!canSpawnCompressionWave()) return;
  const y = H * 0.3 + Math.random() * H * 0.4;
  compressions.push(new CompressionWave(y));
}

// Auto-launch
function autoBurst(time) {
  if (time - lastAutoBurst > 2000) {
    lastAutoBurst = time;
    if (!canLaunchFirework()) return;
    const x = W * 0.2 + Math.random() * W * 0.6;
    const y = H * 0.1 + Math.random() * H * 0.4;
    launchFirework(x, y);
    // Sometimes double-burst
    if (Math.random() > 0.5 && canLaunchFirework()) {
      setTimeout(() => {
        if (canLaunchFirework()) {
          launchFirework(x + (Math.random() - 0.5) * 200, y + (Math.random() - 0.5) * 100);
        }
      }, 200 + Math.random() * 400);
    }
  }
}

// Token drip (background noise)
let tokenDripTimer = 0;
function tokenDrip(time) {
  if (time - tokenDripTimer > 300) {
    tokenDripTimer = time;
    tokensInWindow += Math.floor(Math.random() * 50);
    if (!canSpawnScreenEffect()) return;
    const th = THEMES[currentTheme];
    const text = SAMPLE_TOKENS[Math.floor(Math.random() * SAMPLE_TOKENS.length)];
    const x = Math.random() * W;
    const y = H * 0.8 + Math.random() * H * 0.2;
    const size = 10 + Math.random() * 6;
    const life = 60 + Math.random() * 20;
    screenEffects.push(new FloatingText(x, y, text, th.tokenColor, size, life, 0, -0.2 - Math.random() * 0.15));
  }
}

function animate(time) {
  const dt = time - lastTime;
  lastTime = time;

  // Fade trail — derive from theme bg
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,.21)';
  ctx.fillRect(0, 0, W, H);

  if (reducedMotion()) {
    ctx.clearRect(0, 0, W, H);
    fireworks.length = compressions.length = burstParticles.length = screenEffects.length = 0;
    requestAnimationFrame(animate);
    return;
  }
  ctx.globalCompositeOperation = 'lighter';

  // Auto burst
  autoBurst(time);

  // Token drip
  tokenDrip(time);

  // Compression timer
  if (time - lastCompression > COMPRESSION_INTERVAL) {
    lastCompression = time;
    triggerCompression();
    // Big burst on compression
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        launchFirework(W * 0.2 + Math.random() * W * 0.6, H * 0.1 + Math.random() * H * 0.3);
      }, i * 300);
    }
  }

  // Update compression bar
  const compressProgress = ((time - lastCompression) / COMPRESSION_INTERVAL) * 100;
  document.getElementById('compress-bar').style.width = compressProgress + '%';

  // Update token display
  const tDisplay = typeof tokensInWindow.toLocaleString === 'function' ? tokensInWindow.toLocaleString() : String(tokensInWindow);
  const totalDisplay = typeof totalTokens.toLocaleString === 'function' ? totalTokens.toLocaleString() : String(totalTokens);
  document.getElementById('token-count').textContent =
    `${tDisplay} tokens · total generated: ${totalDisplay}`;
  updateComboMeter(time);

  // Update, draw, and cull fireworks
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const f = fireworks[i];
    f.update();
    f.draw();
    if (!f.alive) fireworks.splice(i, 1);
  }

  // Update, draw, and cull compressions
  for (let i = compressions.length - 1; i >= 0; i--) {
    const c = compressions[i];
    c.update();
    c.draw();
    if (!c.alive) compressions.splice(i, 1);
  }

  // Update, draw, and cull burst particles
  for (let i = burstParticles.length - 1; i >= 0; i--) {
    const p = burstParticles[i];
    p.update();
    p.draw();
    if (!p.alive) burstParticles.splice(i, 1);
  }

  // Update, draw, and cull screen effects
  for (let i = screenEffects.length - 1; i >= 0; i--) {
    const effect = screenEffects[i];
    effect.update();
    effect.draw();
    if (!effect.alive) screenEffects.splice(i, 1);
  }

  requestAnimationFrame(animate);
}

// Initial burst
setTimeout(() => {
  launchFirework(W * 0.5, H * 0.2);
  setTimeout(() => launchFirework(W * 0.3, H * 0.3), 500);
  setTimeout(() => launchFirework(W * 0.7, H * 0.15), 800);
}, 300);

lastCompression = performance.now();
lastAutoBurst = performance.now();
requestAnimationFrame(animate);

// ═══════════════════════════════════════════
// TOE-KAN CLICKER GAME
// ═══════════════════════════════════════════
var save = createNewSave();
var SAVE_VERSION = 2;
var LEGACY_SAVE_KEY = "toekan_save";
var SLOT_KEYS = ["toekan-save-slot-1", "toekan-save-slot-2", "toekan-save-slot-3"];
var CURRENT_SLOT_KEY = "toekan-current-slot";
var gameStarted = false;
var activeLevelKey = 'garden';
var currentSlot = null;
var selectedSlot = 1;
function createNewSave() {
  return P.normalizeSave({toes:0, farms:{}, lastAccruedAt:Date.now()});
}
function migrateSave(record) {
  return record ? P.normalizeSave(record) : createNewSave();
}

function getSlotKey(slot) {
  return SLOT_KEYS[slot - 1] || SLOT_KEYS[0];
}

function getSlotName(slot) {
  return "Slot " + slot;
}

function parseSlot(slot) {
  const result = Store.read(slot);
  return result.ok && !result.empty ? result : null;
}

function slotHasSave(slot) {
  var slotData = parseSlot(slot);
  return !!(slotData && slotData.state);
}

function readCurrentSlot() {
  try {
    const slot = localStorage.getItem(CURRENT_SLOT_KEY);
    return /^[1-3]$/.test(slot) ? Number(slot) : null;
  } catch { return null; }
}

function writeCurrentSlot(slot) {
  currentSlot = slot;
  selectedSlot = slot || selectedSlot;
  try {
    if (slot) localStorage.setItem(CURRENT_SLOT_KEY, String(slot));
    else localStorage.removeItem(CURRENT_SLOT_KEY);
  } catch { reportSave('Could not update the Continue shortcut.', true); }
}

function getSlotSummary(slot) {
  var slotData = parseSlot(slot);
  if (!slotData || !slotData.state) return null;
  var state = migrateSave(slotData.state);
  var level = GAME_LEVELS.find(function(item) { return item.key === state.activeLevelKey; }) || GAME_LEVELS[0];
  return {
    toes: state.toes || 0,
    toePerClick: state.toePerClick || 1,
    toePerSec: state.toePerSec || 0,
    worldName: level.name,
    savedAt: slotData.savedAt || state.lastSavedAt || null
  };
}

function formatSavedAt(value) {
  if (!value) return "Unknown";
  var date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString();
}

function refreshStartScreen() {
  var continueBtn = document.getElementById("home-continue");
  var loadBtn = document.getElementById("home-load");
  var current = readCurrentSlot();
  if (continueBtn) {
    continueBtn.disabled = !(current && slotHasSave(current));
    continueBtn.textContent = current && slotHasSave(current) ? "Continue " + getSlotName(current) : "Continue";
  }
  if (loadBtn) loadBtn.disabled = !slotHasSave(selectedSlot);
  renderSlotList();
}

function renderSlotList() {
  var list = document.getElementById("slot-list");
  if (!list) return;
  list.innerHTML = "";
  for (var slot = 1; slot <= 3; slot++) {
    var summary = getSlotSummary(slot);
    var card = document.createElement("div");
    card.className = "slot-card" + (slot === selectedSlot ? " selected" : "") + (summary ? "" : " empty");
    card.dataset.slot = String(slot);
    var meta = summary
      ? "Toes: " + fmt(summary.toes) + "<br>" +
        "Click: +" + fmt(summary.toePerClick) + "<br>" +
        "Passive: " + fmt(summary.toePerSec) + " /sec<br>" +
        "World: " + summary.worldName + "<br>" +
        "Saved: " + formatSavedAt(summary.savedAt)
      : Store.read(slot).empty ? 'Empty' : 'Unreadable save. Back it up before replacing.';
    card.innerHTML = '<div class="slot-name">' + getSlotName(slot) + '</div>' +
      '<div class="slot-meta">' + meta + '</div>' +
      '<div class="slot-actions">' +
        '<button class="ui-btn primary" data-action="new" data-slot="' + slot + '">New</button>' +
        '<button class="ui-btn" data-action="load" data-slot="' + slot + '"' + (summary ? "" : " disabled") + '>Load</button>' +
        '<button class="ui-btn delete" data-action="delete" data-slot="' + slot + '"' + (Store.read(slot).empty ? ' disabled' : '') + '>Delete</button>' +
      '</div>';
    card.addEventListener("click", function(event) {
      var button = event.target.closest("button");
      var targetSlot = Number.parseInt((button || event.currentTarget).dataset.slot, 10);
      if (!targetSlot) return;
      selectedSlot = targetSlot;
      if (button && button.dataset.action === "new") {
        startNewGameInSlot(targetSlot);
      } else if (button && button.dataset.action === "load") {
        loadSlot(targetSlot, true);
      } else if (button && button.dataset.action === "delete") {
        deleteSaveSlot(targetSlot, true);
      } else {
        refreshStartScreen();
      }
    });
    list.appendChild(card);
  }
}

function startNewGameInSlot(slot) {
  const old = Store.read(slot);
  if (!old.empty && !window.confirm('Start fresh in ' + getSlotName(slot) + '? The previous contents will be backed up.')) return;
  const fresh = createNewSave();
  const result = old.empty ? Store.write(slot, fresh) : Store.import(slot, JSON.stringify(fresh));
  if (!result.ok) { reportSave(result.error, true); return; }
  loadSlot(slot, true);
}

function deleteSaveSlot(slot, askConfirm) {
  if (!slot) return false;
  if (askConfirm && !window.confirm("Delete " + getSlotName(slot) + "? This cannot be undone.")) return false;
  try {
    localStorage.removeItem(getSlotKey(slot));
    if (readCurrentSlot() === slot) localStorage.removeItem(CURRENT_SLOT_KEY);
  } catch(e) {
    console.warn("delete save failed", e);
    showToast("Could not delete " + getSlotName(slot));
    return false;
  }
  if (currentSlot === slot) {
    currentSlot = null;
    gameStarted = false;
    save = migrateSave(createNewSave());
    activeLevelKey = save.activeLevelKey || 'garden';
    firstPurchaseDone = false;
    recalc();
    applyTheme(getActiveGameLevel().theme);
    updateHUD();
    drawFarm();
    showHomeScreen();
  }
  selectedSlot = slot;
  refreshStartScreen();
  showToast(getSlotName(slot) + " deleted");
  return true;
}

function loadSlot(slot, shouldStart) {
  const row = Store.read(slot);
  if (!row.ok || row.empty) {
    showToast(row.empty ? getSlotName(slot) + ' is empty' : 'Could not load ' + getSlotName(slot) + ': ' + row.error);
    return false;
  }
  writeCurrentSlot(slot);
  save = row.state;
  activeLevelKey = isGameLevelUnlocked(getActiveGameLevelFor(save.activeLevelKey)) ? save.activeLevelKey : 'garden';
  save.activeLevelKey = activeLevelKey;
  firstPurchaseDone = totalFarmCount() > 0;
  recalc();
  if (shouldStart) {
    const now = Date.now();
    const previous = migrateSave(save);
    const reward = P.accrueOffline(save, now);
    const stored = Store.write(slot, save, now);
    if (!stored.ok) {
      save = previous;
      save.lastAccruedAt = Math.max(save.lastAccruedAt ?? now, now);
      recalc();
      reportSave('Offline progress could not be saved: ' + stored.error, true);
    } else {
      reportSave('Saved');
      if (reward.amount > 0) showToast('While away: +' + fmt(reward.amount) + ' toe-kans');
    }
  }
  applyTheme(getActiveGameLevel().theme);
  updateHUD();
  drawFarm();
  renderLevelList();
  if (shouldStart) startGame();
  return true;
}

function continueCurrentSlot() {
  var slot = readCurrentSlot();
  if (slot && loadSlot(slot, true)) return;
  showHomeScreen();
}

function resetCurrentSave() {
  if (!currentSlot) {
    showToast("No active slot");
    showHomeScreen();
    return;
  }
  deleteSaveSlot(currentSlot, true);
}

function toggleFarmLandscape() {
  var panel = document.getElementById('farm-landscape');
  if (!panel) return;
  panel.classList.toggle('farm-expanded');
  panel.classList.add('farm-tab-active');
  farmLandscapeState = '';
  renderFarmView();
  scheduleFarmBranchUpdate();
  setTimeout(scheduleFarmBranchUpdate, 220);
  setTimeout(function() {
    if (panel) panel.classList.remove('farm-tab-active');
  }, 180);
}

function bindFarmTabShortcut() {
  document.addEventListener('keydown', function(e) {
    if (e.defaultPrevented || !gameStarted || e.altKey || e.ctrlKey || e.metaKey ||
        e.target.closest?.('input, textarea, select, [contenteditable], dialog[open]')) return;
    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      document.getElementById('farm-shop')?.scrollIntoView({block:'nearest'});
      document.querySelector('#farm-shop button')?.focus({preventScroll:true});
    }
    if (e.code === 'Space' && !e.repeat && !e.target.closest?.('button, a, summary, [role=button]')) {
      e.preventDefault();
      document.getElementById('gather')?.click();
    }
  });
}

var GAME_LEVELS = [
  { key:'garden', name:'Starter Garden', minLevel:1, theme:'midnight', bonus:1, desc:'Learn the click loop.' },
  { key:'beach', name:'Sunny Beach', minLevel:3, theme:'ocean', bonus:1.05, desc:'+5% manual clicks.' },
  { key:'ember', name:'Ember Market', minLevel:6, theme:'ember', bonus:1.1, desc:'+10% manual clicks.' },
  { key:'aurora', name:'Aurora Peak', minLevel:10, theme:'aurora', bonus:1.18, desc:'+18% manual clicks.' },
  { key:'moon', name:'Moonlit Lagoon', minLevel:16, theme:'ocean', bonus:1.28, desc:'+28% manual clicks.' },
  { key:'canopy', name:'Crown Canopy', minLevel:25, theme:'midnight', bonus:1.42, desc:'+42% manual clicks.' }
];

var ACHIEVEMENTS = [
  { key:'first_click', name:'First Toe-Kan', desc:'Click once', test:function(){ return save.totalClicks >= 1; } },
  { key:'ten_clicks', name:'Click Cadet', desc:'Click 10 times', test:function(){ return save.totalClicks >= 10; } },
  { key:'first_farm', name:'Tiny Farmer', desc:'Buy a farm', test:function(){ return totalFarmCount() >= 1; } },
  { key:'level_5', name:'Level 5', desc:'Reach player level 5', test:function(){ return getPlayerLevel() >= 5; } },
  { key:'first_prestige', name:'Alpha Prestige', desc:'Prestige once', test:function(){ return (save.totalPrestiges || 0) >= 1; } }
];

function totalFarmCount() {
  return FARMS.reduce(function(sum, f) { return sum + (save.farms[f.key] || 0); }, 0);
}

function getPlayerLevel() {
  return Math.max(1, Math.floor(Math.sqrt((save.lifetimeToes || 0) / 50)) + 1);
}

function getLevelProgress() {
  var level = getPlayerLevel();
  var current = Math.pow(level - 1, 2) * 50;
  var next = Math.pow(level, 2) * 50;
  var earned = Math.max(0, (save.lifetimeToes || 0) - current);
  return { level:level, current:current, next:next, pct:Math.min(100, (earned / Math.max(1, next - current)) * 100) };
}

function unlockedAchievementCount() {
  return ACHIEVEMENTS.filter(function(a) { return !!save.achievements[a.key]; }).length;
}

function checkAchievements() {
  var unlocked = false;
  ACHIEVEMENTS.forEach(function(a) {
    if (!save.achievements[a.key] && a.test()) {
      save.achievements[a.key] = Date.now();
      save.lastAchievement = a.name;
      unlocked = true;
      showToast('Achievement: ' + a.name);
      flashStat('achievement-status');
    }
  });
  if (unlocked) scheduleSave();
}

var FARMS = [
  {key:'chicken',  emoji:'🐣', name:'Chick Coop',   cost:25,    clickGain:1, walk:true},
  {key:'cow',     emoji:'🐄', name:'Milky Cow',    cost:150,   clickGain:3, walk:true},
  {key:'pig',     emoji:'🐖', name:'Pig Pen',      cost:260,   clickGain:4, walk:true},
  {key:'sheep',   emoji:'🐑', name:'Sheep Fold',   cost:420,   clickGain:5, walk:true},
  {key:'dog',     emoji:'🐕', name:'Farm Dog',     cost:520,   clickGain:6, walk:true},
  {key:'crop',    emoji:'🌽', name:'Corn Plot',    cost:80,    clickGain:2},
  {key:'barn',    emoji:'🏠', name:'Little Barn',  cost:600,   clickGain:8},
  {key:'garden',  emoji:'🌺', name:'Tropical Garden', cost:1200, clickGain:15},
  {key:'orchard', emoji:'🥭', name:'Mango Grove',  cost:3000,  clickGain:30},
  {key:'pond',    emoji:'🐸', name:'Toad Pond',    cost:8000,  clickGain:60},
  {key:'mill',    emoji:'🌬️', name:'Breeze Mill',  cost:20000, clickGain:120},
  {key:'temple',  emoji:'🏯', name:'Toco Temple',  cost:100000,clickGain:300},
  {key:'ranch',   emoji:'🐂', name:'Toucan Ranch', cost:400000,clickGain:750, walk:true},
  {key:'horse',   emoji:'🐎', name:'Pasture Horse', cost:650000,clickGain:900, walk:true},
  {key:'arena',   emoji:'🎪', name:'Feast Arena',  cost:2000000,clickGain:2000},
  {key:'kingdom', emoji:'👑', name:'Beak Kingdom', cost:100000000,clickGain:10000}
];
const FARM_TIERS = {
  chicken:1, cow:1, pig:1, sheep:1, dog:1, crop:1,
  barn:2, garden:2, orchard:2,
  pond:3, mill:3, temple:3,
  ranch:4, horse:4, arena:4, kingdom:4
};
const FARM_BUILDING_ROWS = [
  ['arena','kingdom'],
  ['pond','mill','temple'],
  ['barn','garden','orchard']
];
const FARM_BUILDING_KEYS = FARM_BUILDING_ROWS.reduce(function(all, row) { return all.concat(row); }, []);
const FARM_ANIMAL_KEYS = ['chicken','cow','pig','sheep','dog','horse','ranch'];
const FARM_TREE_KEYS = FARM_BUILDING_KEYS.concat(FARM_ANIMAL_KEYS);
const FARM_RECOMMENDED_PATH = ['chicken','cow','pig','sheep','dog','barn','garden','orchard','pond','mill','temple','ranch','arena','kingdom'];
const COW_PER_SEC_BONUS = 0.1;
const PIG_CLICK_BONUS = 0.05;
const DOG_CRIT_CHANCE = 0.03;
const DOG_CRIT_MULTIPLIER = 2;
const HORSE_SPEED_BONUS = 0.08;
const BARN_PER_SEC_BONUS = 0.05;
const RANCH_PER_SEC_BONUS = 0.08;
function getTier(key){ return FARM_TIERS[key] || 1; }
function isTierUnlocked(tier){
  if (!window.save) return tier <= 1;
  const counts = window.save.farms || {};
  const farms = Object.keys(counts);
  const tierCounts = (t) => farms.filter(k => FARM_TIERS[k] === t).reduce((a,k)=>a + (counts[k]||0), 0);
  if (tier === 1) return true;
  if (tier === 2) return tierCounts(1) >= 5;
  if (tier === 3) return tierCounts(2) >= 10;
  if (tier === 4) return tierCounts(3) >= 15;
  return false;
}

function getFarmLevel(key) {
  return (save.farmLevels && save.farmLevels[key]) || 1;
}

function addFarmXP(key, amount) {
  if (!save.farmExp) save.farmExp = {};
  if (!save.farmLevels) save.farmLevels = {};
  if (getFarmLevel(key) >= 100) return false;
  save.farmExp[key] = Math.min(1e9, (save.farmExp[key] || 0) + amount);
  let leveled = false;
  while (canLevelUpFarm(key)) {
    leveled = true;
    save.farmExp[key] -= Math.floor(100 * Math.pow(save.farmLevels[key], 1.3));
    save.farmLevels[key] = (save.farmLevels[key] || 1) + 1;
  }
  return leveled;
}

function canLevelUpFarm(key) {
  var lvl = getFarmLevel(key);
  var exp = (save.farmExp && save.farmExp[key]) || 0;
  return lvl < 100 && exp >= Math.floor(100 * Math.pow(lvl, 1.3));
}

function fmt(n) {
  if (n < 1000) return Math.floor(n).toLocaleString();
  var u = ["","K","M","B","T","Qa","Qi"];
  var i = 0;
  while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return n.toFixed(2) + u[i];
}

function recalc() {
  var tpc = 1, tps = 0, m = 1;
  for (var i = 0; i < FARMS.length; i++) {
    var f = FARMS[i], c = save.farms[f.key] || 0;
    if (c === 0) continue;
    var lvl = getFarmLevel(f.key);
    var lvlMult = 1 + (lvl - 1) * 0.15;
    tpc += f.clickGain * c * lvlMult;
    tps += f.clickGain * c * 2 * lvlMult;
  }
  var cowCount = save.farms.cow || 0;
  var pigCount = save.farms.pig || 0;
  var dogCount = save.farms.dog || 0;
  var barnCount = save.farms.barn || 0;
  var ranchCount = save.farms.ranch || 0;
  var horseCount = save.farms.horse || 0;
  tpc *= 1 + pigCount * PIG_CLICK_BONUS;
  tps *= 1 + cowCount * COW_PER_SEC_BONUS + barnCount * BARN_PER_SEC_BONUS + ranchCount * RANCH_PER_SEC_BONUS;
  save.passiveBonus = cowCount + barnCount + ranchCount;
  save.criticalClickChance = Math.min(0.35, dogCount * DOG_CRIT_CHANCE);
  save.animalSpeedBonus = Math.min(0.8, horseCount * HORSE_SPEED_BONUS + ranchCount * 0.04);
  save.toePerClick = tpc * (1 + save.featherUpgrades.clickBoost * .12);
  save.toePerSec = tps * (1 + save.featherUpgrades.farmBoost * .15);
  save.mult = m * getPrestigeMultiplier();
}

function farmCost(f) {
  var c = save.farms[f.key] || 0;
  return Math.floor(f.cost * Math.pow(1.15, c));
}

function flashFarmNode(key) {
  var node = document.querySelector('#farm-landscape .farm-node[data-farm-key="' + key + '"]');
  if (!node) return;
  node.classList.remove('buy-flash');
  void node.offsetWidth;
  node.classList.add('buy-flash');
  setTimeout(function() { node.classList.remove('buy-flash'); }, 320);
}

function buyFarm(idx, options) {
  options = options || {};
  var f = FARMS[idx];
  if (!gameStarted) return {ok:false,reason:'not-playing',count:0};
  if (!f || !isTierUnlocked(getTier(f.key))) return { ok:false, reason:'locked', count:0 };
  var purchaseCount = getMaxAffordableFarmPurchases(f, options.max ? Infinity : options.count === 10 ? 10 : 1);
  if (purchaseCount <= 0) return { ok:false, reason:'funds', count:0 };
  tickIncome();
  var beforeClick = save.toePerClick * save.mult;
  var beforeSec = save.toePerSec * save.mult;
  var bought = 0;
  while (bought < purchaseCount) {
    var cost = farmCost(f);
    if (save.toes < cost) break;
    save.toes -= cost;
    save.farms[f.key] = (save.farms[f.key] || 0) + 1;
    addFarmXP(f.key, 25);
    bought++;
  }
  if (!bought) return { ok:false, reason:'funds', count:0 };
  checkFirstFarm();
  recalc();
  checkAchievements();
  updateHUD();
  drawFarm();
  requestAnimationFrame(function() { flashFarmNode(f.key); });
  var clickDelta = (save.toePerClick * save.mult) - beforeClick;
  var secDelta = (save.toePerSec * save.mult) - beforeSec;
  showToast((bought > 1 ? "Bought x" + bought + " " + f.name : "Bought! " + f.name) +
    ": +" + fmt(clickDelta) + " per click, +" + fmt(secDelta) + " /sec");
  flashStat("toe-count");
  flashStat("click-power");
  flashStat("per-sec");
  saveGame();
  closeFarmTooltip();
  var col = THEMES[currentTheme].particleColors[Math.floor(Math.random() * 8)];
  spawnBurst(window.innerWidth - 200, 300 + Math.random() * 200, col);
  return { ok:true, reason:null, count:bought };
}

function updateHUD() {
  var progress = getLevelProgress();
  document.getElementById("toe-count").textContent = fmt(save.toes);
  document.getElementById("per-sec").textContent = fmt(save.toePerSec * save.mult) + " /sec";
  document.getElementById("click-power").textContent = "+" + fmt(save.toePerClick * save.mult) + " per click";
  var cc = document.getElementById("click-count");
  if (cc) cc.textContent = "Clicks: " + fmt(save.totalClicks || 0);
  var level = document.getElementById("level-status");
  if (level) level.textContent = "Level " + progress.level + " · " + Math.floor(progress.pct) + "% to next";
  var gameLevel = document.getElementById("game-level-status");
  if (gameLevel) gameLevel.textContent = "World: " + getActiveGameLevel().name +
    " · " + Math.round((getActiveGameLevel().bonus - 1) * 100) + "% click bonus";
  var levelFill = document.getElementById("level-fill");
  if (levelFill) levelFill.style.width = progress.pct + "%";
  var ach = document.getElementById("achievement-status");
  if (ach) ach.textContent = "Achievements: " + unlockedAchievementCount() + "/" + ACHIEVEMENTS.length +
    (save.lastAchievement ? " · " + save.lastAchievement : "");
  var pr = document.getElementById("prestige-status");
  if (pr) pr.textContent = "Prestige: " + fmt(save.toes) + " / " + fmt(prestigeRequirement()) +
    " · " + (save.totalPrestiges || 0) + " done";
  var fd = document.getElementById("feather-display");
  if (fd) fd.textContent = "🪶 Golden Feathers: " + (save.goldenFeathers || 0);
  renderFarmView();
  window.NightGarden?.refresh();
}

function buildWalkingFarmAnimals() {
  var counts = (save && save.farms) || {};
  var walkingFarms = FARMS.filter(function(f) { return f.walk; });
  var used = {};
  var animals = [];
  while (animals.length < MAX_FARM_ANIMALS) {
    var added = false;
    for (var i = 0; i < walkingFarms.length && animals.length < MAX_FARM_ANIMALS; i++) {
      var farm = walkingFarms[i];
      used[farm.key] = used[farm.key] || 0;
      if ((counts[farm.key] || 0) <= used[farm.key]) continue;
      used[farm.key]++;
      animals.push({ key:farm.key, id:farm.key + '-' + used[farm.key] });
      added = true;
    }
    if (!added) break;
  }
  return animals;
}

function syncFarmAnimals(canvas) {
  var desired = buildWalkingFarmAnimals();
  if (!farmAnimalAnim) {
    farmAnimalAnim = { canvas:null, ctx:null, animals:[], count:0, raf:0, lastTime:0, dpr:1 };
  }
  var anim = farmAnimalAnim;
  anim.canvas = canvas;
  anim.ctx = canvas.getContext('2d');
  resizeAnimalCanvas(anim);
  var canvasWidth = anim.canvas.width / (anim.dpr || 1);
  var previous = {};
  anim.animals.forEach(function(animal) { previous[animal.id] = animal; });
  anim.animals = desired.map(function(item, idx) {
    var spread = desired.length > 1 ? idx / (desired.length - 1) : 0.5;
    var existing = previous[item.id] || {};
    return {
      id: item.id,
      key: item.key,
      x: typeof existing.x === 'number' ? existing.x : 18 + spread * Math.max(24, canvasWidth - 52),
      lane: idx,
      laneOffset: ((idx * 17) % 25) - 12,
      dir: existing.dir || (idx % 2 === 0 ? 1 : -1),
      speed: existing.speed || 14 + (idx % 5) * 3,
      stepSeed: idx * 0.45
    };
  });
  anim.count = anim.animals.length;
  if (anim.count === 0) {
    clearAnimalCanvas(anim);
    if (anim.raf) cancelAnimationFrame(anim.raf);
    anim.raf = 0;
    anim.lastTime = 0;
    return;
  }
  if (!anim.raf) {
    anim.lastTime = 0;
    updateFarmAnimals(performance.now());
  }
}

function resizeAnimalCanvas(anim) {
  if (!anim || !anim.canvas) return;
  var rect = anim.canvas.getBoundingClientRect();
  var hostRect = anim.canvas.parentElement ? anim.canvas.parentElement.getBoundingClientRect() : rect;
  var cssWidth = rect.width || hostRect.width || window.innerWidth;
  var cssHeight = rect.height || hostRect.height || 160;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var width = Math.max(1, Math.round(cssWidth * dpr));
  var height = Math.max(1, Math.round(cssHeight * dpr));
  if (anim.canvas.width !== width || anim.canvas.height !== height) {
    anim.canvas.width = width;
    anim.canvas.height = height;
  }
  anim.dpr = dpr;
}

function clearAnimalCanvas(anim) {
  if (anim && anim.ctx && anim.canvas) anim.ctx.clearRect(0, 0, anim.canvas.width, anim.canvas.height);
}

function updateFarmAnimals(time) {
  var anim = farmAnimalAnim;
  if (!anim || !anim.canvas || !anim.canvas.isConnected || anim.count <= 0) {
    if (anim) { anim.raf = 0; anim.lastTime = 0; }
    return;
  }
  resizeAnimalCanvas(anim);
  var dpr = anim.dpr || 1;
  var width = anim.canvas.width / dpr;
  var height = anim.canvas.height / dpr;
  var dt = anim.lastTime && !reducedMotion() ? Math.min(0.05, (time - anim.lastTime) / 1000) : 0;
  anim.lastTime = time;
  clearAnimalCanvas(anim);
  anim.ctx.save();
  anim.ctx.scale(dpr, dpr);
  anim.ctx.imageSmoothingEnabled = false;
  var speedMult = 1 + ((save && save.animalSpeedBonus) || 0);
  var drawList = anim.animals.slice();
  for (var i = 0; i < drawList.length; i++) {
    var animal = drawList[i];
    var minX = 12;
    var maxX = Math.max(minX + 24, width - 34);
    animal.x += animal.dir * animal.speed * speedMult * dt;
    if (animal.x >= maxX) { animal.x = maxX; animal.dir = -1; }
    if (animal.x <= minX) { animal.x = minX; animal.dir = 1; }
    animal.drawY = Math.max(34, height - 12 - (animal.lane % 4) * 10 + animal.laneOffset);
  }
  drawList.sort(function(a, b) { return a.drawY - b.drawY; });
  for (var j = 0; j < drawList.length; j++) {
    var item = drawList[j];
    var frame = Math.floor((time / 260) + item.stepSeed) % 2;
    var bob = frame === 0 ? 0 : -1;
    drawFarmAnimalSprite(anim.ctx, item.key, Math.round(item.x), Math.round(item.drawY + bob), item.dir, frame);
  }
  anim.ctx.restore();
  anim.raf = requestAnimationFrame(updateFarmAnimals);
}

function fillPixelRects(ctx, color, rects) {
  ctx.fillStyle = color;
  for (var i = 0; i < rects.length; i++) {
    var r = rects[i];
    ctx.fillRect(r[0], r[1], r[2], r[3]);
  }
}

function drawFarmAnimalSprite(ctx, key, x, y, dir, frame) {
  ctx.save();
  ctx.translate(x, y);
  if (dir < 0) ctx.scale(-1, 1);
  ctx.translate(-12, -22);
  if (key === 'cow') drawCowSprite(ctx, frame);
  else if (key === 'pig') drawPigSprite(ctx, frame);
  else if (key === 'sheep') drawSheepSprite(ctx, frame);
  else if (key === 'dog') drawDogSprite(ctx, frame);
  else if (key === 'horse') drawHorseSprite(ctx, frame, false);
  else if (key === 'ranch') drawHorseSprite(ctx, frame, true);
  else drawChickenSprite(ctx, frame);
  ctx.restore();
}

function drawChickenSprite(ctx, frame) {
  ctx.fillStyle = '#fff7df';
  ctx.fillRect(5, 8, 13, 10);
  ctx.fillRect(9, 4, 9, 8);
  ctx.fillStyle = '#e33b35';
  ctx.fillRect(11, 1, 3, 3);
  ctx.fillRect(14, 2, 3, 3);
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(18, 6, 4, 3);
  ctx.fillStyle = '#111';
  ctx.fillRect(15, 6, 2, 2);
  ctx.fillStyle = '#f0e4c4';
  ctx.fillRect(7, 10, 5, 5);
  ctx.fillStyle = '#f5a623';
  if (frame === 0) {
    ctx.fillRect(9, 18, 2, 5);
    ctx.fillRect(15, 18, 2, 4);
  } else {
    ctx.fillRect(8, 18, 2, 4);
    ctx.fillRect(16, 18, 2, 5);
  }
}

function drawCowSprite(ctx, frame) {
  fillPixelRects(ctx, '#f7f7f0', [[3,7,14,10],[14,4,7,7]]);
  fillPixelRects(ctx, '#111', [[6,9,4,4],[12,13,4,3],[17,6,2,2]]);
  fillPixelRects(ctx, '#d8c58c', [[15,2,2,3],[20,2,2,3]]);
  fillPixelRects(ctx, '#f0c8a4', [[19,9,4,3]]);
  fillPixelRects(ctx, '#222', frame === 0 ? [[6,17,2,5],[14,17,2,4]] : [[5,17,2,4],[15,17,2,5]]);
}

function drawPigSprite(ctx, frame) {
  fillPixelRects(ctx, '#ff9fc0', [[3,9,14,8],[13,6,8,7]]);
  fillPixelRects(ctx, '#ff7aa8', [[18,10,5,3],[0,10,3,2]]);
  fillPixelRects(ctx, '#111', [[17,8,2,2]]);
  fillPixelRects(ctx, '#d94f82', [[20,11,1,1],[22,11,1,1],[1,8,2,2],[0,7,1,1]]);
  fillPixelRects(ctx, '#a84c63', frame === 0 ? [[6,17,2,4],[14,17,2,5]] : [[5,17,2,5],[15,17,2,4]]);
}

function drawSheepSprite(ctx, frame) {
  fillPixelRects(ctx, '#fff8e8', [[3,8,4,4],[6,6,5,5],[10,7,5,4],[14,8,4,5],[5,11,13,6]]);
  fillPixelRects(ctx, '#1d1d1d', [[16,6,5,6],[18,8,2,2]]);
  fillPixelRects(ctx, '#111', frame === 0 ? [[7,17,2,5],[14,17,2,4]] : [[6,17,2,4],[15,17,2,5]]);
}

function drawDogSprite(ctx, frame) {
  fillPixelRects(ctx, '#9a5b2e', [[4,9,13,8],[14,6,6,6],[2,8,3,3]]);
  fillPixelRects(ctx, '#6b351c', [[13,5,3,6],[18,7,3,5],[1,6,2,3]]);
  fillPixelRects(ctx, '#111', [[17,8,2,2]]);
  fillPixelRects(ctx, '#7b3f20', frame === 0 ? [[6,17,2,5],[14,17,2,4]] : [[5,17,2,4],[15,17,2,5]]);
}

function drawHorseSprite(ctx, frame, saddle) {
  fillPixelRects(ctx, '#8b4f25', [[3,9,14,8],[14,5,6,8]]);
  fillPixelRects(ctx, '#4b2614', [[12,5,3,7],[1,8,3,6],[18,12,4,2]]);
  fillPixelRects(ctx, '#111', [[18,7,2,2]]);
  if (saddle) fillPixelRects(ctx, '#d23b3b', [[8,8,6,4], [9,7,4,1]]);
  fillPixelRects(ctx, '#5b3018', frame === 0 ? [[6,17,2,5],[14,17,2,4],[17,17,2,5]] : [[5,17,2,4],[13,17,2,5],[18,17,2,4]]);
}

function renderFarmSpritePreview(canvas, key, frame) {
  if (!canvas) return;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var cssWidth = 34;
  var cssHeight = 30;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  canvas.style.width = cssWidth + 'px';
  canvas.style.height = cssHeight + 'px';
  var previewCtx = canvas.getContext('2d');
  previewCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  previewCtx.clearRect(0, 0, cssWidth, cssHeight);
  previewCtx.imageSmoothingEnabled = false;
  drawFarmAnimalSprite(previewCtx, key, 16, 25, 1, frame || 0);
}

function getFarmIconMarkup(item, owned) {
  return item && item.walk
    ? '<canvas class="farm-sprite-preview" data-sprite-key="' + item.key + '" aria-hidden="true"></canvas>'
    : '<div class="emoji">' + getFarmNodeEmoji(item.key, owned || 0) + '</div>';
}

function isFarmVisibleInLandscape(item) {
  if (!item) return false;
  var owned = (save && save.farms && save.farms[item.key]) || 0;
  return owned > 0 || isTierUnlocked(getTier(item.key));
}

function getVisibleFarmItems(keys) {
  return keys.map(function(key) {
    return FARMS.find(function(f) { return f.key === key; });
  }).filter(function(item) {
    return isFarmVisibleInLandscape(item);
  });
}

function getFarmItems(keys) {
  return keys.map(function(key) {
    return FARMS.find(function(f) { return f.key === key; });
  }).filter(Boolean);
}

function getFarmTreeScene(expanded) {
  return expanded ? getFarmItems(FARM_TREE_KEYS) : getVisibleFarmItems(FARM_TREE_KEYS);
}

function getRecommendedPathNames() {
  return FARM_RECOMMENDED_PATH.map(function(key) {
    var item = FARMS.find(function(f) { return f.key === key; });
    return item ? item.name : key;
  });
}

function getNextRecommendedFarmKey() {
  for (var i = 0; i < FARM_RECOMMENDED_PATH.length; i++) {
    var key = FARM_RECOMMENDED_PATH[i];
    var item = FARMS.find(function(f) { return f.key === key; });
    if (!item) continue;
    var owned = (save && save.farms && save.farms[key]) || 0;
    if (owned <= 0) return key;
  }
  return null;
}

function getRecommendedFarmBranches() {
  var pairs = [];
  for (var i = 0; i < FARM_RECOMMENDED_PATH.length - 1; i++) {
    pairs.push([FARM_RECOMMENDED_PATH[i], FARM_RECOMMENDED_PATH[i + 1]]);
  }
  return pairs;
}

function getFarmNodeClass(item, owned, nextRecommendedKey) {
  var cls = 'farm-node';
  var unlocked = isTierUnlocked(getTier(item.key));
  if (!unlocked) cls += ' locked';
  else if (owned > 0) cls += ' owned';
  else cls += ' available';
  if (FARM_RECOMMENDED_PATH.indexOf(item.key) >= 0) cls += ' recommended';
  if (item.key === nextRecommendedKey) cls += ' recommended-next';
  if (item.key === 'chicken' && owned > 0) cls += ' coop-building';
  return cls;
}

function bindFarmNode(node, item, panel) {
  function openNodeTooltip(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    var f = FARMS.find(function(x) { return x.key === item.key; });
    if (!f) return;
    var currentOwned = (save && save.farms && save.farms[f.key]) || 0;
    var currentCost = farmCost(f);
    openFarmTooltip(node, f, currentOwned, currentCost);
  }
  node.addEventListener('click', openNodeTooltip);
  node.setAttribute('tabindex', '0');
  node.addEventListener('keydown', function(e) {
    if (!e || !e.key) return;
    if (e.key === 'Enter' || e.key === ' ') {
      openNodeTooltip(e);
      panel.focus();
    }
  });
}

function updateFarmBranches() {
  var panel = document.getElementById('farm-landscape');
  if (!panel) return;
  var layer = panel.querySelector('.farm-branch-layer');
  var tree = panel.querySelector('.farm-tree');
  if (!layer || !tree) return;
  layer.replaceChildren();
  if (!panel.classList.contains('farm-expanded')) return;
  var treeRect = tree.getBoundingClientRect();
  var nextRecommendedKey = getNextRecommendedFarmKey();
  getRecommendedFarmBranches().forEach(function(pair) {
    var parent = panel.querySelector('.farm-node[data-farm-key="' + pair[0] + '"]');
    var child = panel.querySelector('.farm-node[data-farm-key="' + pair[1] + '"]');
    if (!parent || !child) return;
    var a = parent.getBoundingClientRect();
    var b = child.getBoundingClientRect();
    var x1 = a.left + a.width / 2 - treeRect.left;
    var y1 = a.top + a.height - treeRect.top;
    var x2 = b.left + b.width / 2 - treeRect.left;
    var y2 = b.top - treeRect.top;
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
    var line = document.createElement('div');
    var ownedPath = parent.classList.contains('owned') && child.classList.contains('owned');
    line.className = 'farm-branch' + (ownedPath ? ' owned' : '');
    if (child.dataset.farmKey === nextRecommendedKey) line.className += ' recommended-next';
    line.style.left = x1 + 'px';
    line.style.top = y1 + 'px';
    line.style.width = len + 'px';
    line.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
    layer.appendChild(line);
  });
}

var farmBranchUpdateQueued = false;
function scheduleFarmBranchUpdate() {
  if (farmBranchUpdateQueued) return;
  farmBranchUpdateQueued = true;
  requestAnimationFrame(function() {
    farmBranchUpdateQueued = false;
    updateFarmBranches();
  });
}

function createFarmNode(item, counts, panel, nextRecommendedKey) {
  var owned = counts[item.key] || 0;
  var node = document.createElement('div');
  node.className = getFarmNodeClass(item, owned, nextRecommendedKey);
  node.dataset.farmKey = item.key;
  node.innerHTML = getFarmIconMarkup(item, owned) +
    '<div class="owned-mark">✓</div>' +
    '<div class="label">' + item.name + '</div>' +
    '<div class="count">x' + owned + '</div>' +
    '<div class="tier-badge">Tier ' + getTier(item.key) + ' · ' + fmt(farmCost(item)) + '</div>' +
    '<div class="bonus">' + getFarmShortBonusText(item) + '</div>';
  renderFarmSpritePreview(node.querySelector('.farm-sprite-preview'), item.key, owned % 2);
  bindFarmNode(node, item, panel);
  return node;
}

function appendFarmZoneNode(track, item, counts, panel, nextRecommendedKey) {
  if (!isFarmVisibleInLandscape(item)) return;
  track.appendChild(createFarmNode(item, counts, panel, nextRecommendedKey));
}

function renderFarmView() {
  var panel = document.getElementById('farm-landscape');
  if (!panel) return;
  var counts = (save && save.farms) || {};
  var expanded = panel.classList.contains('farm-expanded');
  var scene = getFarmTreeScene(expanded);
  var nextRecommendedKey = getNextRecommendedFarmKey() || '';
  var nextState = scene.map(function(item) {
    return item.key + ':' + (counts[item.key] || 0) + ':' + isTierUnlocked(getTier(item.key));
  }).join('|') + ':expanded=' + expanded + ':next=' + nextRecommendedKey;
  var existingAnimalLayer = panel.querySelector('.farm-animal-layer');
  if (farmLandscapeState === nextState && existingAnimalLayer) {
    syncFarmAnimals(existingAnimalLayer);
    return;
  }
  farmLandscapeState = nextState;
  panel.replaceChildren();
  var title = document.createElement('div');
  title.className = 'farm-landscape-title';
  title.textContent = 'Farm Skill Tree';
  panel.appendChild(title);
  var pathHint = document.createElement('div');
  pathHint.className = 'farm-path-hint';
  pathHint.innerHTML = '<strong>Recommended path:</strong> ' + getRecommendedPathNames().join(' → ');
  panel.appendChild(pathHint);
  var ground = document.createElement('div');
  ground.className = 'farm-ground';
  panel.appendChild(ground);
  var animalLayer = document.createElement('canvas');
  animalLayer.className = 'farm-animal-layer';
  animalLayer.setAttribute('aria-hidden', 'true');
  panel.appendChild(animalLayer);
  var tree = document.createElement('div');
  tree.className = 'farm-tree';
  var branchLayer = document.createElement('div');
  branchLayer.className = 'farm-branch-layer';
  tree.appendChild(branchLayer);
  var buildingsZone = document.createElement('div');
  buildingsZone.className = 'farm-zone farm-buildings-zone';
  buildingsZone.innerHTML = '<div class="farm-zone-label">Buildings</div>';
  var buildingsTrack = document.createElement('div');
  buildingsTrack.className = 'farm-zone-track farm-buildings-track';
  if (expanded) {
    FARM_BUILDING_ROWS.forEach(function(rowKeys) {
      var visibleItems = getFarmItems(rowKeys);
      if (visibleItems.length === 0) return;
      var row = document.createElement('div');
      var tier = getTier(visibleItems[0].key);
      row.className = 'farm-tier-row farm-tier-' + tier;
      visibleItems.forEach(function(item) {
        row.appendChild(createFarmNode(item, counts, panel, nextRecommendedKey));
      });
      buildingsTrack.appendChild(row);
    });
  } else {
    getVisibleFarmItems(FARM_BUILDING_KEYS).forEach(function(item) {
      appendFarmZoneNode(buildingsTrack, item, counts, panel, nextRecommendedKey);
    });
  }
  buildingsZone.appendChild(buildingsTrack);
  tree.appendChild(buildingsZone);
  var animalsZone = document.createElement('div');
  animalsZone.className = 'farm-zone farm-animals-zone';
  animalsZone.innerHTML = '<div class="farm-zone-label">Animals</div>';
  var animalsTrack = document.createElement('div');
  animalsTrack.className = 'farm-zone-track farm-animals-track';
  var animalItems = expanded ? getFarmItems(FARM_ANIMAL_KEYS) : getVisibleFarmItems(FARM_ANIMAL_KEYS);
  animalItems.forEach(function(item) {
    if (expanded) animalsTrack.appendChild(createFarmNode(item, counts, panel, nextRecommendedKey));
    else appendFarmZoneNode(animalsTrack, item, counts, panel, nextRecommendedKey);
  });
  animalsZone.appendChild(animalsTrack);
  tree.appendChild(animalsZone);
  panel.appendChild(tree);
  var tt = document.createElement('div');
  tt.id = 'farm-tooltip';
  tt.className = 'farm-tooltip';
  panel.appendChild(tt);
  panel.setAttribute('tabindex', '0');
  if (!panel._farmPointerBound) {
    panel._farmPointerBound = true;
    panel.addEventListener('pointerdown', function() {
      panel.classList.add('farm-tab-active');
    });
    panel.addEventListener('pointerup', function() {
      panel.classList.remove('farm-tab-active');
    });
    panel.addEventListener('pointerleave', function() {
      panel.classList.remove('farm-tab-active');
    });
  }
  requestAnimationFrame(function() {
    if (animalLayer.isConnected) syncFarmAnimals(animalLayer);
    scheduleFarmBranchUpdate();
  });

  if (!panel._landscapeBound) {
    panel._landscapeBound = true;
    panel.addEventListener('click', function(e) {
      var closeBtn = e.target && e.target.classList && e.target.classList.contains('tt-close') ? e.target : null;
      if (closeBtn) { closeFarmTooltip(); return; }
    });
  }
}

function drawFarm() {
  renderFarmView();
}

function showToast(msg) {
  var t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  t.style.color = THEMES[currentTheme].textBright;
  document.getElementById("toasts").appendChild(t);
  setTimeout(function() { t.remove(); }, 3000);
}

var MILESTONES = [10,100,1000,10000,100000,1000000,10000000,100000000,1000000000];
var MSGS = ["First 10 Toe-Kans!","Century of Toes!","One Thousand!","Ten Thousand!","100K Toes!","ONE MILLION!","10 Million!","100 Million!","ONE BILLION!"];
var firstPurchaseDone = false;
function checkFirstFarm(){
  if (!firstPurchaseDone && save.milestones.length === 0) {
    firstPurchaseDone = true;
    showToast("🌱 Farm Started!");
  }
}

function checkMilestones() {
  for (var i = 0; i < MILESTONES.length; i++) {
    if (save.toes >= MILESTONES[i] && save.milestones.indexOf(MILESTONES[i]) === -1) {
      save.milestones.push(MILESTONES[i]);
      showToast(MSGS[i]);
      for (var j = 0; j < 5; j++) {
        (function(d) {
          setTimeout(function() {
            launchFirework(W * (0.2 + Math.random() * 0.6), H * (0.2 + Math.random() * 0.4));
          }, d);
        })(j * 150);
      }
    }
  }
}

function spawnGolden() {
  if (document.querySelector(".golden-fly")) return;
  var el = document.createElement("button");
  el.type = 'button';
  el.className = "golden-fly";
  el.setAttribute('aria-label','Catch golden spark');
  el.textContent = "\uD83D\uDC62";
  var y = 80 + Math.random() * (H * 0.5);
  el.style.top = y + "px";
  el.style.left = "-40px";
  document.body.appendChild(el);
  var start = performance.now();
  var dur = 3000 + Math.random() * 2000;
  function anim(t) {
    var p = (t - start) / dur;
    if (p >= 1) { el.remove(); return; }
    el.style.left = (reducedMotion() ? W / 2 : -40 + (W + 80) * p) + 'px';
    requestAnimationFrame(anim);
  }
  requestAnimationFrame(anim);
  el.addEventListener("click", function(e) {
    e.stopPropagation();
    var bonus = Math.max(save.toePerSec * 60, 100);
    P.earn(save, bonus);
    save.goldenClicks++;
    showToast("GOLDEN! +" + fmt(bonus));
    spawnBurst(el.offsetLeft + 14, el.offsetTop + 14, "#ffd700");
    el.remove();
    updateHUD();
    drawFarm();
    checkAchievements();
    saveGame();
  });
}

function spawnBurst(x, y, color) {
  if (!canSpawnBurstParticles()) return;
  const highLoad = visualLoadFactor() >= HIGH_LOAD_EFFECT_THRESHOLD;
  const count = highLoad ? 6 : 20;
  for (var i = 0; i < count; i++) {
    var a = Math.random() * Math.PI * 2;
    var sp = 1 + Math.random() * 3;
    burstParticles.push(new Particle(x, y, color, sp, a, 30 + Math.random() * 30, 1.5 + Math.random() * 1.5));
    if (burstParticles.length >= MAX_BURST_PARTICLES) break;
  }
}

function reducedMotion() {
  return window.NightGarden?.reducedMotion() ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function reportSave(message, failed = false) {
  for (const target of document.querySelectorAll('[data-save-status]')) {
    if (target.textContent !== message) target.textContent = message;
    target.dataset.failed = String(failed);
  }
}
function saveGame() {
  if (!currentSlot || !gameStarted) return false;
  const result = Store.write(currentSlot, save);
  if (!result.ok) {
    reportSave('Save failed: ' + result.error, true);
    return false;
  }
  reportSave('Saved');
  return true;
}
function loadGame() {
  const migration = Store.migrateLegacy();
  selectedSlot = readCurrentSlot() || 1;
  if (migration.migrated) {
    try { localStorage.setItem(CURRENT_SLOT_KEY,'1'); } catch {}
  } else if (!migration.ok) reportSave('Could not migrate legacy save: ' + migration.error, true);
  currentSlot = null;
  save = createNewSave();
}
const prestigeRequirement = () => P.prestigeCost(save);
const calculateFeathers = () => P.feathersFor(save);
const getPrestigeMultiplier = () => P.productionMultiplier(save);
const canAscend = () => P.canAscend(save);
function finishProgression(message) {
  recalc();
  checkAchievements();
  updateHUD();
  drawFarm();
  saveGame();
  showToast(message);
}
function prestigeReset() {
  if (!gameStarted) return false;
  tickIncome();
  const feathers = P.doPrestige(save);
  if (!feathers) return false;
  finishProgression('+' + feathers + ' Golden Feathers!');
  return true;
}
function ascend() {
  if (!gameStarted || !P.canAscend(save)) return false;
  tickIncome();
  P.doAscend(save);
  finishProgression('Toucan Ascension!');
  spawnBurst(W / 2,H / 2,'#f8b9ff');
  return true;
}

let hiddenSince = null;
function tickIncome() {
  if (!gameStarted || !currentSlot || hiddenSince !== null || document.hidden) return;
  const result = P.accrueActive(save, Date.now());
  if (result.amount <= 0) return;
  let leveled = false;
  for (const f of FARMS) {
    const count = save.farms[f.key] || 0;
    if (count) leveled = addFarmXP(f.key, f.clickGain * count * 2 * save.mult * result.seconds) || leveled;
  }
  if (leveled) recalc();
  checkMilestones();
  checkAchievements();
  updateHUD();
  scheduleFarmDraw();
}
function initGame() {
  loadGame();
  recalc();
  applyTheme(getActiveGameLevel().theme);
  updateHUD();
  drawFarm();
  renderLevelList();
  showHomeScreen();
  setInterval(function() { if (!document.hidden) { tickIncome(); saveGame(); } }, 8000);
  window.addEventListener('pagehide', function() { tickIncome(); saveGame(); });
  document.addEventListener('visibilitychange', function() {
    if (!gameStarted || !currentSlot) {hiddenSince = null; return;}
    if (document.hidden) {
      hiddenSince ??= Date.now();
      saveGame();
    } else if (hiddenSince !== null) {
      hiddenSince = null;
      const previous = migrateSave(save);
      const result = P.accrueOffline(save, Date.now());
      if (!saveGame()) {
        save = previous;
        save.lastAccruedAt = Math.max(save.lastAccruedAt ?? 0, Date.now());
        recalc();
      } else if (result.amount > 0) showToast('While away: +' + fmt(result.amount) + ' toe-kans');
      updateHUD();
    }
  });
  setInterval(tickIncome, 200);
  let goldenTimer = 0;
  setInterval(function() {
    if (!gameStarted || !currentSlot || document.hidden) return;
    goldenTimer++;
    if (goldenTimer > 225 && Math.random() < .02 + save.featherUpgrades.goldenChance * .008) {
      spawnGolden();
      goldenTimer = 0;
    }
  },1000);
}
window.addEventListener('DOMContentLoaded', function() {
  const btnStart = document.getElementById('btn-start');
  const btnSave = document.getElementById('btn-save');
  const btnQuit = document.getElementById('btn-quit');
  const homeContinue = document.getElementById('home-continue');
  const homeNew = document.getElementById('home-new');
  const homeLoad = document.getElementById('home-load');
  const homeQuit = document.getElementById('home-quit');
  const hudBlurToggle = document.getElementById('hud-blur-toggle');
  if (btnStart) btnStart.onclick = showHomeScreen;
  if (homeContinue) homeContinue.onclick = continueCurrentSlot;
  if (homeNew) homeNew.onclick = function() { startNewGameInSlot(selectedSlot); };
  if (homeLoad) homeLoad.onclick = function() { loadSlot(selectedSlot, true); };
  if (btnSave) btnSave.onclick = saveNow;
  if (btnQuit) btnQuit.onclick = quitGame;
  if (homeQuit) homeQuit.onclick = quitGame;
  if (hudBlurToggle) hudBlurToggle.onclick = toggleHudBlur;
  bindFarmTabShortcut();
  applyHudBlurPreference();
  if (typeof initGame === 'function') initGame();
});
