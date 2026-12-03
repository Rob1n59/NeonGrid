import { CONFIG } from './config.js';
import { NetworkManager, distToSegment } from './network.js';
import { Enemy, Projectile, Particle } from './entities.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Éléments UI
const uiBits = document.getElementById('ui-bits');
const uiCoreHp = document.getElementById('ui-core-hp');
const uiKills = document.getElementById('ui-kills');
const uiTime = document.getElementById('ui-time');
const gameOverScreen = document.getElementById('game-over');
const goKills = document.getElementById('go-kills');
const goTime = document.getElementById('go-time');
const buildBtns = document.querySelectorAll('.build-btn');

// État du jeu
let network, enemies, projectiles, particles;
let bits, kills, elapsedTime, spawnTimer, isGameOver;
let selectedType = 'turret';
let counts = { turret: 0, generator: 0, pylon: 0 };
let mouse = { x: 0, y: 0, inside: false };

const SAVE_KEY = 'neon_grid_save_v1';
let saveTimer = 0;

function saveGame() {
    if (isGameOver || !network) return;
    const data = {
        bits,
        kills,
        elapsedTime,
        counts,
        network: network.serialize(),        
        enemies: enemies.map(e => e.serialize()),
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

function updateUI() {
    uiBits.textContent = Math.floor(bits);
    uiCoreHp.textContent = Math.max(0, Math.ceil((network.core.hp / network.core.maxHp) * 100)) + '%';
    uiKills.textContent = kills;

    const mins = String(Math.floor(elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(elapsedTime % 60)).padStart(2, '0');
    uiTime.textContent = `${mins}:${secs}`;

    for (const type of ['turret', 'generator', 'pylon']) {
        document.getElementById(`cost-${type}`).textContent = getCost(type) + ' bits';
    }
}

function initGame(forceNew = false) {
    enemies = [];
    projectiles = [];
    particles = [];
    spawnTimer = 1.0;
    saveTimer = 0;
    isGameOver = false;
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

// Sélection dans la barre du bas
buildBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        buildBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedType = btn.dataset.type;
    });
});

document.getElementById('btn-restart').addEventListener('click', () => initGame(true));

// Gestion de la souris (coordonnées centrées sur le Noyau)
canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX - canvas.width / 2;
    mouse.y = e.clientY - canvas.height / 2;
    mouse.inside = true;
});

canvas.addEventListener('mouseleave', () => { mouse.inside = false; });

canvas.addEventListener('click', () => {
    if (isGameOver) return;
    const cost = getCost(selectedType);
    if (bits < cost) return;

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

function spawnEnemy() {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.hypot(canvas.width / 2, canvas.height / 2) + 40;
    const difficulty = 1 + elapsedTime / 25; // Difficulté progressive continue
    enemies.push(new Enemy(Math.cos(angle) * dist, Math.sin(angle) * dist, difficulty));
}

function update(dt) {
    if (isGameOver) return;

    elapsedTime += dt;
    network.update(dt);
    saveTimer += dt;
    if (saveTimer >= 5) {
        saveGame();
        saveTimer = 0;
    }

    // Spawn des ennemis (s'accélère doucement avec le temps)
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        spawnEnemy();
        spawnTimer = Math.max(0.28, 1.8 - elapsedTime * 0.012);
    }

    // Tir automatique des tourelles et du Noyau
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
                node.fireCooldown = 1 / stats.fireRate;
            }
        }
    }

    // Mise à jour des projectiles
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

    // Déplacement et attaque des ennemis
    for (const e of enemies) {
        let blocked = false;

        // 1. Collision avec une structure
        for (const node of network.nodes) {
            if (Math.hypot(e.x - node.x, e.y - node.y) < e.radius + node.radius + 2) {
                node.takeDamage(e.damage * dt);
                blocked = true;
                break;
            }
        }

        // 2. Collision avec un mur (segment)
        if (!blocked) {
            for (const link of network.links) {
                if (distToSegment(e.x, e.y, link.a.x, link.a.y, link.b.x, link.b.y) < e.radius + 4) {
                    link.takeDamage(e.damage * dt);
                    blocked = true;
                    break;
                }
            }
        }

        // 3. Avance vers le Noyau si non bloqué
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

    // Vérification Game Over
    if (network.core.hp <= 0) {
        isGameOver = true;
        goKills.textContent = kills;
        goTime.textContent = uiTime.textContent;
        gameOverScreen.classList.remove('hidden');
        clearSave();
    }

    updateUI();
}

function drawPreview() {
    if (!mouse.inside || isGameOver) return;

    const connections = network.getValidConnections(mouse.x, mouse.y);
    const canAfford = bits >= getCost(selectedType);
    const isValid = connections !== null && canAfford;
    const stats = CONFIG.STRUCTURES[selectedType];

    ctx.save();
    // Lignes en pointillés vers les futurs murs
    if (connections) {
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = isValid ? 'rgba(0, 243, 255, 0.7)' : 'rgba(255, 42, 85, 0.6)';
        ctx.lineWidth = 2;
        for (const target of connections) {
            ctx.beginPath();
            ctx.moveTo(mouse.x, mouse.y);
            ctx.lineTo(target.x, target.y);
            ctx.stroke();
        }
    }

    // Portée de la tourelle en aperçu
    if (stats.range) {
        ctx.setLineDash([4, 8]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, stats.range, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Fantôme de la structure
    ctx.setLineDash([]);
    ctx.strokeStyle = isValid ? stats.color : '#ff2a55';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, stats.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

function draw() {
    // Fond sombre
    ctx.fillStyle = '#07090e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    // Centre la caméra sur le Noyau (0, 0)
    ctx.translate(canvas.width / 2, canvas.height / 2);

    // Grille de fond très discrète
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

// Boucle principale 60 FPS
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