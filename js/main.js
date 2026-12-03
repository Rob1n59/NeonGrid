import { CONFIG } from './config.js';
import { NetworkManager, distToSegment } from './network.js';
import { Enemy, Projectile, Particle } from './entities.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Éléments UI
const uiBits = document.getElementById('ui-bits');
const uiEnergy = document.getElementById('ui-energy');
const uiCoreHp = document.getElementById('ui-core-hp');
const uiKills = document.getElementById('ui-kills');
const uiTime = document.getElementById('ui-time');
const btnPause = document.getElementById('btn-pause');
const pauseBanner = document.getElementById('pause-banner');
const gameOverScreen = document.getElementById('game-over');
const goKills = document.getElementById('go-kills');
const goTime = document.getElementById('go-time');
const buildBtns = document.querySelectorAll('.build-btn');

// État du jeu
let network, enemies, projectiles, particles;
let bits, kills, elapsedTime, spawnTimer, waveTimer, isGameOver, isPaused;
let selectedType = 'turret';
let counts = { turret: 0, generator: 0, pylon: 0 };
let mouse = { x: 0, y: 0, inside: false };

const SAVE_KEY = 'neon_grid_save_v2';
let saveTimer = 0;

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function getCost(type) {
    const s = CONFIG.STRUCTURES[type];
    return Math.floor(s.baseCost * Math.pow(s.costScale, counts[type]));
}

function hasEnoughEnergy(type) {
    const cost = CONFIG.STRUCTURES[type].energyCost || 0;
    if (cost === 0) return true;
    const energy = network.getEnergyStats();
    return (energy.used + cost) <= energy.max;
}

function updateUI() {
    uiBits.textContent = Math.floor(bits);
    uiCoreHp.textContent = Math.max(0, Math.ceil((network.core.hp / network.core.maxHp) * 100)) + '%';
    uiKills.textContent = kills;

    const energy = network.getEnergyStats();
    uiEnergy.textContent = `${energy.used} / ${energy.max} ⚡`;
    uiEnergy.classList.toggle('overload', energy.overloaded);

    const mins = String(Math.floor(elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(elapsedTime % 60)).padStart(2, '0');
    uiTime.textContent = `${mins}:${secs}`;

    for (const type of ['turret', 'generator', 'pylon']) {
        document.getElementById(`cost-${type}`).textContent = getCost(type) + ' bits';
    }
}

function saveGame() {
    if (isGameOver || !network) return;
    const data = {
        bits,
        kills,
        elapsedTime,
        counts,
        network: network.serialize(),
        enemies: enemies.map(e => e.serialize())
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

function clearSave() {
    localStorage.removeItem(SAVE_KEY);
}

function loadGame() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    try {
        const data = JSON.parse(raw);
        if (!data.network || !data.network.nodes) return false;

        network = new NetworkManager();
        network.deserialize(data.network);
        bits = data.bits;
        kills = data.kills;
        elapsedTime = data.elapsedTime;
        counts = data.counts;
        enemies = (data.enemies || []).map(e => Enemy.deserialize(e));
        return true;
    } catch (e) {
        clearSave();
        return false;
    }
}

function setPaused(state) {
    if (isGameOver) return;
    isPaused = state;
    btnPause.textContent = isPaused ? '▶' : '⏸';
    pauseBanner.classList.toggle('hidden', !isPaused);
    if (isPaused) saveGame();
}

function initGame(forceNew = false) {
    enemies = [];
    projectiles = [];
    particles = [];
    spawnTimer = 1.0;
    waveTimer = 45.0;
    saveTimer = 0;
    isGameOver = false;
    isPaused = false;
    btnPause.textContent = '⏸';
    pauseBanner.classList.add('hidden');
    gameOverScreen.classList.add('hidden');

    if (!forceNew && loadGame()) {
        updateUI();
        return;
    }

    clearSave();
    network = new NetworkManager();
    bits = CONFIG.START_BITS;
    kills = 0;
    elapsedTime = 0;
    counts = { turret: 0, generator: 0, pylon: 0 };
    updateUI();
}

// Événements UI
btnPause.addEventListener('click', (e) => {
    e.stopPropagation();
    setPaused(!isPaused);
});

buildBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        buildBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedType = btn.dataset.type;
    });
});

document.getElementById('btn-restart').addEventListener('click', () => initGame(true));

// Souris
canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX - canvas.width / 2;
    mouse.y = e.clientY - canvas.height / 2;
    mouse.inside = true;
});

canvas.addEventListener('mouseleave', () => { mouse.inside = false; });

canvas.addEventListener('click', () => {
    if (isGameOver || isPaused) return;
    const cost = getCost(selectedType);
    if (bits < cost || !hasEnoughEnergy(selectedType)) return;

    if (network.addNode(mouse.x, mouse.y, selectedType)) {
        bits -= cost;
        counts[selectedType]++;
        for (let i = 0; i < 8; i++) {
            particles.push(new Particle(mouse.x, mouse.y, CONFIG.STRUCTURES[selectedType].color));
        }
        updateUI();
        saveGame();
    }
});

function spawnEnemy(forcedType = null) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.hypot(canvas.width / 2, canvas.height / 2) + 40;
    const difficulty = 1 + elapsedTime / 20;

    let type = forcedType;
    if (!type) {
        const r = Math.random();
        if (elapsedTime > 60 && r < 0.22) type = 'breaker';
        else if (elapsedTime > 30 && r < 0.55) type = 'scout';
        else type = 'hunter';
    }

    enemies.push(new Enemy(Math.cos(angle) * dist, Math.sin(angle) * dist, difficulty, type));
}

function update(dt) {
    if (isGameOver || isPaused) return;

    elapsedTime += dt;
    network.update(dt);

    // Sauvegarde auto toutes les 5 secondes
    saveTimer += dt;
    if (saveTimer >= 5) {
        saveGame();
        saveTimer = 0;
    }

    // Spawn continu
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        spawnEnemy();
        spawnTimer = Math.max(0.22, 1.55 - elapsedTime * 0.013);
    }

    // Pic d'ennemis toutes les 45 secondes
    waveTimer -= dt;
    if (waveTimer <= 0) {
        const burstCount = 4 + Math.floor(elapsedTime / 40);
        for (let i = 0; i < burstCount; i++) {
            spawnEnemy(i === 0 && elapsedTime >= 60 ? 'breaker' : 'scout');
        }
        waveTimer = 45.0;
    }

    // Tir automatique (cadence divisée par 2 si Surcharge)
    const energy = network.getEnergyStats();
    const fireRateMult = energy.overloaded ? 0.5 : 1.0;

    for (const node of network.nodes) {
        if (!node.powered) continue;
        const stats = CONFIG.STRUCTURES[node.type];
        if (!stats.fireRate) continue;

        node.fireCooldown -= dt;
        if (node.fireCooldown <= 0) {
            let closest = null;
            let minDist = stats.range;

            for (const e of enemies) {
                const d = Math.hypot(e.x - node.x, e.y - node.y);
                if (d < minDist) {
                    minDist = d;
                    closest = e;
                }
            }

            if (closest) {
                projectiles.push(new Projectile(node.x, node.y, closest, stats.damage, node.color));
                node.fireCooldown = 1 / (stats.fireRate * fireRateMult);
            }
        }
    }

    // Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.update(dt);
        if (p.life <= 0) {
            projectiles.splice(i, 1);
            continue;
        }
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + 5) {
                e.hp -= p.damage;
                particles.push(new Particle(p.x, p.y, p.color));
                projectiles.splice(i, 1);
                if (e.hp <= 0) {
                    bits += e.reward;
                    kills++;
                    for (let k = 0; k < 6; k++) particles.push(new Particle(e.x, e.y, e.color));
                    enemies.splice(j, 1);
                }
                break;
            }
        }
    }

    // Ennemis
    for (const e of enemies) {
        let blocked = false;

        for (const node of network.nodes) {
            if (Math.hypot(e.x - node.x, e.y - node.y) < e.radius + node.radius + 2) {
                node.takeDamage(e.damage * dt);
                blocked = true;
                break;
            }
        }

        if (!blocked) {
            for (const link of network.links) {
                if (distToSegment(e.x, e.y, link.a.x, link.a.y, link.b.x, link.b.y) < e.radius + 4) {
                    link.takeDamage(e.damage * dt);
                    blocked = true;
                    break;
                }
            }
        }

        if (!blocked) {
            const angle = Math.atan2(-e.y, -e.x);
            e.x += Math.cos(angle) * e.speed * dt;
            e.y += Math.sin(angle) * e.speed * dt;
        }
    }

    // Particules
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update(dt);
        if (particles[i].life <= 0) particles.splice(i, 1);
    }

    // Game Over
    if (network.core.hp <= 0) {
        isGameOver = true;
        clearSave();
        goKills.textContent = kills;
        goTime.textContent = uiTime.textContent;
        gameOverScreen.classList.remove('hidden');
    }

    updateUI();
}

function drawPreview() {
    if (!mouse.inside || isGameOver || isPaused) return;

    const connections = network.getValidConnections(mouse.x, mouse.y);
    const canAfford = bits >= getCost(selectedType);
    const enoughEnergy = hasEnoughEnergy(selectedType);
    const isValid = connections !== null && canAfford && enoughEnergy;
    const stats = CONFIG.STRUCTURES[selectedType];

    ctx.save();
    if (connections) {
        ctx.setLineDash([6, 6]);
        // Si c'est un générateur valide, on affiche les liens en ambre pour montrer la zone de bouclier
        if (isValid) {
            ctx.strokeStyle = selectedType === 'generator' ? 'rgba(255, 183, 3, 0.85)' : 'rgba(0, 243, 255, 0.7)';
        } else {
            ctx.strokeStyle = 'rgba(255, 42, 85, 0.6)';
        }
        ctx.lineWidth = 2;
        for (const target of connections) {
            ctx.beginPath();
            ctx.moveTo(mouse.x, mouse.y);
            ctx.lineTo(target.x, target.y);
            ctx.stroke();
        }
    }

    if (stats.range) {
        ctx.setLineDash([4, 8]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, stats.range, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.strokeStyle = isValid ? stats.color : '#ff2a55';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, stats.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

function draw() {
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    const step = 60;
    for (let x = -canvas.width / 2; x < canvas.width / 2; x += step) {
        ctx.beginPath(); ctx.moveTo(x, -canvas.height / 2); ctx.lineTo(x, canvas.height / 2); ctx.stroke();
    }
    for (let y = -canvas.height / 2; y < canvas.height / 2; y += step) {
        ctx.beginPath(); ctx.moveTo(-canvas.width / 2, y); ctx.lineTo(canvas.width / 2, y); ctx.stroke();
    }

    network.draw(ctx);
    drawPreview();
    enemies.forEach(e => e.draw(ctx));
    projectiles.forEach(p => p.draw(ctx));
    particles.forEach(p => p.draw(ctx));

    ctx.restore();
}

let lastTime = performance.now();
function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
}

window.addEventListener('beforeunload', saveGame);
initGame();
requestAnimationFrame(loop);