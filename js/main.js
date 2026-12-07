import { CONFIG } from './config.js';
import { NetworkManager, distToSegment } from './network.js';
import { Enemy, Projectile, LightningBolt, Particle } from './entities.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI
const uiWave = document.getElementById('ui-wave');
const uiPhaseLabel = document.getElementById('ui-phase-label');
const uiPhaseValue = document.getElementById('ui-phase-value');
const btnSkipPhase = document.getElementById('btn-skip-phase');
const uiBits = document.getElementById('ui-bits');
const uiEnergy = document.getElementById('ui-energy');
const uiCoreHp = document.getElementById('ui-core-hp');
const btnLabo = document.getElementById('btn-labo');
const uiSpBadge = document.getElementById('ui-sp-badge');
const btnPause = document.getElementById('btn-pause');
const pauseBanner = document.getElementById('pause-banner');
const nodeMenu = document.getElementById('node-menu');
const nmTitle = document.getElementById('nm-title');
const nmStats = document.getElementById('nm-stats');
const nmActions = document.getElementById('nm-actions');
const laboModal = document.getElementById('labo-modal');
const laboSp = document.getElementById('labo-sp');
const laboContent = document.getElementById('labo-content');
const gameOverScreen = document.getElementById('game-over');
const goWave = document.getElementById('go-wave');
const goKills = document.getElementById('go-kills');
const goTime = document.getElementById('go-time');
const goShardsGained = document.getElementById('go-shards-gained');
const goShardsTotal = document.getElementById('go-shards-total');
const prestigeList = document.getElementById('prestige-list');
const buildBtns = document.querySelectorAll('.build-btn');

// Sauvegardes
const SAVE_KEY = 'neon_grid_save_v4';
const META_KEY = 'neon_grid_meta_v4';

let meta = loadMeta();

// État de la partie
let network, enemies, projectiles, bolts, particles;
let bits, kills, elapsedTime, isGameOver, isPaused;
let wave, phase, compileTimer, waveQueue, spawnTimer, waveAngles;
let skillPoints, skills, seenEnemies;
let selectedType = 'turret';
let selectedNode = null;
let activeLaboTab = 'skills';
let counts = { turret: 0, tesla: 0, generator: 0, repair: 0, pylon: 0 };
let mouse = { x: 0, y: 0, inside: false };
let camera = { x: 0, y: 0, zoom: 1.0, dragging: false, lastX: 0, lastY: 0 };
let saveTimer = 0;

function loadMeta() {
    try {
        const raw = localStorage.getItem(META_KEY);
        if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { shards: 0, upgrades: { dmg: 0, wall: 0, bits: 0, energy: 0 } };
}

function saveMeta() {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
}

function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function screenToWorld(sx, sy) {
    return {
        x: (sx - canvas.width / 2 - camera.x) / camera.zoom,
        y: (sy - canvas.height / 2 - camera.y) / camera.zoom
    };
}

function worldToScreen(wx, wy) {
    return {
        x: wx * camera.zoom + canvas.width / 2 + camera.x,
        y: wy * camera.zoom + canvas.height / 2 + camera.y
    };
}

function getCompileDuration(w) {
    return Math.min(CONFIG.MAX_COMPILE_TIME, CONFIG.BASE_COMPILE_TIME + (w - 1) * CONFIG.COMPILE_TIME_STEP);
}

function isStructureUnlocked(type) {
    const req = CONFIG.STRUCTURES[type].unlockSkill;
    if (!req) return true;
    return (skills[req] || 0) > 0;
}

function getCost(type) {
    const s = CONFIG.STRUCTURES[type];
    return Math.floor(s.baseCost * Math.pow(s.costScale, counts[type] || 0));
}

function hasEnoughEnergy(type) {
    const cost = CONFIG.STRUCTURES[type].energyCost || 0;
    if (cost === 0) return true;
    const energy = network.getEnergyStats();
    return (energy.used + cost) <= energy.max;
}

// Préparation d'une vague (angles d'attaque + file d'ennemis)
function prepareWave(w) {
    phase = 'compilation';
    compileTimer = getCompileDuration(w);
    waveQueue = [];

    // 1 secteur au départ, 2 secteurs à partir de la vague 4, 3 à partir de la vague 9
    const sectorCount = w >= 9 ? 3 : (w >= 4 ? 2 : 1);
    const baseAngle = Math.random() * Math.PI * 2;
    waveAngles = [];
    for (let i = 0; i < sectorCount; i++) {
        waveAngles.push(baseAngle + (i * (Math.PI * 2 / sectorCount)) + (Math.random() - 0.5) * 0.4);
    }

    // Composition intelligente de la vague
    const totalCount = 5 + w * 3;
    for (let i = 0; i < totalCount; i++) {
        const r = Math.random();
        if (w >= 3 && r < 0.22) waveQueue.push('breaker');
        else if (w >= 2 && r < 0.52) waveQueue.push('scout');
        else waveQueue.push('hunter');
    }

    // Boss Disrupteur toutes les 5 vagues
    if (w % 5 === 0) {
        waveQueue.push('disruptor');
    }
}

function startIntrusion(bonusBits = 0) {
    if (phase !== 'compilation') return;
    if (bonusBits > 0) bits += bonusBits;
    phase = 'intrusion';
    spawnTimer = 0.4;
    updateUI();
    saveGame();
}

function updateBuildBar() {
    buildBtns.forEach(btn => {
        const type = btn.dataset.type;
        const struct = CONFIG.STRUCTURES[type];
        const unlocked = isStructureUnlocked(type);
        btn.classList.toggle('locked', !unlocked);

        const titleEl = btn.querySelector('.btn-title');
        const descEl = btn.querySelector('.btn-desc');
        const costEl = document.getElementById(`cost-${type}`);

        if (unlocked) {
            titleEl.textContent = struct.name;
            if (type === 'tesla') descEl.textContent = 'Arc x3 (-6 ⚡)';
            if (type === 'repair') descEl.textContent = 'Soin local (-3 ⚡)';
            costEl.textContent = getCost(type) + ' bits';
        } else {
            titleEl.textContent = '🔒 ' + struct.name;
            descEl.textContent = 'Labo requis';
            costEl.textContent = getCost(type) + ' bits';
        }
    });
}

function updateUI() {
    uiWave.textContent = wave;
    uiBits.textContent = Math.floor(bits);
    uiCoreHp.textContent = Math.max(0, Math.ceil((network.core.hp / network.core.maxHp) * 100)) + '%';

    const energy = network.getEnergyStats();
    uiEnergy.textContent = `${energy.used} / ${energy.max} ⚡`;
    uiEnergy.classList.toggle('overload', energy.overloaded);

    if (phase === 'compilation') {
        uiPhaseLabel.textContent = 'COMPILATION';
        uiPhaseLabel.className = 'label neon-green';
        uiPhaseValue.textContent = Math.ceil(compileTimer) + 's';
        btnSkipPhase.classList.remove('hidden');
        const bonus = Math.max(2, Math.floor(compileTimer * 0.6));
        btnSkipPhase.textContent = `ASSAUT (+${bonus}) ▶`;
    } else {
        uiPhaseLabel.textContent = 'INTRUSION';
        uiPhaseLabel.className = 'label neon-red';
        uiPhaseValue.textContent = (waveQueue.length + enemies.length) + ' rest.';
        btnSkipPhase.classList.add('hidden');
    }

    if (skillPoints > 0) {
        uiSpBadge.textContent = skillPoints;
        uiSpBadge.classList.remove('hidden');
    } else {
        uiSpBadge.classList.add('hidden');
    }

    updateBuildBar();
    if (selectedNode) updateNodeMenuState();
}

// --- LABO (Compétences, Arsenal, Codex) ---
function openLabo(tab = activeLaboTab) {
    activeLaboTab = tab;
    closeNodeMenu();
    laboModal.classList.remove('hidden');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    renderLabo();
}

function closeLabo() {
    laboModal.classList.add('hidden');
}

function renderLabo() {
    laboSp.textContent = `${skillPoints} PS`;
    laboContent.innerHTML = '';

    if (activeLaboTab === 'skills') {
        const cols = document.createElement('div');
        cols.className = 'skills-columns';

        for (const branch of CONFIG.SKILL_TREE) {
            const col = document.createElement('div');
            col.className = 'skill-branch';
            col.innerHTML = `<div class="branch-title ${branch.color}">${branch.branch}</div>`;

            for (const sk of branch.skills) {
                const lvl = skills[sk.id] || 0;
                const maxed = lvl >= sk.max;
                const card = document.createElement('div');
                card.className = 'skill-card' + (maxed ? ' maxed' : '');
                card.innerHTML = `
                    <div class="sc-head"><span>${sk.name}</span><span>${lvl}/${sk.max}</span></div>
                    <div class="sc-desc">${sk.desc}</div>
                `;
                const btn = document.createElement('button');
                btn.className = 'sc-btn';
                if (maxed) {
                    btn.textContent = 'ACQUIS';
                    btn.disabled = true;
                } else {
                    btn.textContent = `Rechercher (${sk.cost} PS)`;
                    btn.disabled = skillPoints < sk.cost;
                    btn.onclick = () => {
                        if (skillPoints >= sk.cost) {
                            skillPoints -= sk.cost;
                            skills[sk.id] = lvl + 1;
                            saveGame();
                            renderLabo();
                            updateUI();
                        }
                    };
                }
                card.appendChild(btn);
                col.appendChild(card);
            }
            cols.appendChild(col);
        }
        laboContent.appendChild(cols);
    } else if (activeLaboTab === 'arsenal') {
        const grid = document.createElement('div');
        grid.className = 'cards-grid';

        for (const [key, st] of Object.entries(CONFIG.STRUCTURES)) {
            const unlocked = isStructureUnlocked(key);
            const card = document.createElement('div');
            card.className = 'info-card' + (!unlocked ? ' locked-card' : '');
            const tag = unlocked
                ? (st.energyCost ? `-${st.energyCost} ⚡` : (st.energyProvide ? `+${st.energyProvide} ⚡` : '0 ⚡'))
                : '🔒 VERROUILLÉ';

            card.innerHTML = `
                <div class="ic-header">
                    <span style="color:${st.color}">${st.name}</span>
                    <span class="ic-tag">${tag}</span>
                </div>
                <div class="ic-body">
                    ${st.desc}
                    ${!unlocked ? `<div class="ic-weakness" style="color:#ffb703">Condition : ${st.unlockText}</div>` : ''}
                </div>
            `;
            grid.appendChild(card);
        }
        laboContent.appendChild(grid);
    } else if (activeLaboTab === 'codex') {
        const grid = document.createElement('div');
        grid.className = 'cards-grid';

        for (const [key, en] of Object.entries(CONFIG.ENEMIES)) {
            const seen = seenEnemies.includes(key);
            const card = document.createElement('div');
            card.className = 'info-card' + (!seen ? ' locked-card' : '');

            if (!seen) {
                card.innerHTML = `
                    <div class="ic-header"><span>??? ENTITÉ INCONNUE</span><span class="ic-tag">NON RENCONTRÉ</span></div>
                    <div class="ic-body">Survivez aux vagues suivantes pour analyser cette menace.</div>
                `;
            } else {
                card.innerHTML = `
                    <div class="ic-header">
                        <span style="color:${en.color}">${en.name}</span>
                        <span class="ic-tag">${en.armored ? 'BLINDÉ' : 'LÉGER'} | +${en.reward} bits</span>
                    </div>
                    <div class="ic-body">
                        ${en.desc}
                        <div class="ic-weakness">Analyse tactique : ${en.weakness}</div>
                    </div>
                `;
            }
            grid.appendChild(card);
        }
        laboContent.appendChild(grid);
    }
}

// --- Menu contextuel sur une structure ---
function openNodeMenu(node) {
    selectedNode = node;
    nodeMenu.classList.remove('hidden');
    const pos = worldToScreen(node.x, node.y);
    const left = Math.min(window.innerWidth - 255, Math.max(15, pos.x + 24));
    const top = Math.min(window.innerHeight - 250, Math.max(80, pos.y - 40));
    nodeMenu.style.left = `${left}px`;
    nodeMenu.style.top = `${top}px`;
    renderNodeMenu();
}

function closeNodeMenu() {
    selectedNode = null;
    nodeMenu.classList.add('hidden');
}

function updateNodeMenuState() {
    if (!selectedNode || !network.nodes.includes(selectedNode)) {
        closeNodeMenu();
        return;
    }
    const eff = selectedNode.getEffectiveStats(meta.upgrades, skills);
    let statText = `PV : ${Math.ceil(selectedNode.hp)} / ${selectedNode.maxHp}`;
    if (eff.damage > 0) statText += `<br>Dégâts : ${Math.round(eff.damage)} | Cadence : ${eff.fireRate.toFixed(1)}/s`;
    if (eff.energyProvide > 0) statText += `<br>Énergie : +${eff.energyProvide} ⚡`;
    if (eff.repairRate > 0) statText += `<br>Soin local : +${Math.round(eff.repairRate)} PV/s`;
    nmStats.innerHTML = statText;

    nmActions.querySelectorAll('.nm-btn[data-cost]').forEach(btn => {
        if (btn.dataset.locked === '1') {
            btn.disabled = true;
        } else {
            btn.disabled = bits < Number(btn.dataset.cost);
        }
    });
}

function renderNodeMenu() {
    if (!selectedNode || !network.nodes.includes(selectedNode)) {
        closeNodeMenu();
        return;
    }

    const base = CONFIG.STRUCTURES[selectedNode.type];
    const specLabel = selectedNode.spec ? ` [${CONFIG.TURRET_SPECS[selectedNode.spec].name}]` : '';
    nmTitle.textContent = `${base.name} Niv.${selectedNode.level}${specLabel}`;
    nmActions.innerHTML = '';

    // 1. Amélioration / Spécialisation
    if (selectedNode.level < 3) {
        const upgCost = base.upgradeCosts[selectedNode.level - 1];
        if (selectedNode.type === 'turret' && selectedNode.level === 2) {
            const coreReady = network.core.level >= 2;
            for (const specKey of ['rafale', 'railgun']) {
                const sp = CONFIG.TURRET_SPECS[specKey];
                const btn = document.createElement('button');
                btn.className = 'nm-btn';
                btn.dataset.cost = upgCost;
                btn.dataset.locked = coreReady ? '0' : '1';
                btn.disabled = !coreReady || bits < upgCost;
                btn.innerHTML = coreReady
                    ? `<span>Spé. ${sp.name}</span><span>${upgCost} bits</span>`
                    : `<span>🔒 Spé. ${sp.name}</span><span>Noyau Niv.2</span>`;
                btn.onclick = () => {
                    if (coreReady && bits >= upgCost) {
                        bits -= upgCost;
                        selectedNode.upgrade(specKey, upgCost);
                        saveGame();
                        renderNodeMenu();
                        updateUI();
                    }
                };
                nmActions.appendChild(btn);
            }
        } else {
            const btn = document.createElement('button');
            btn.className = 'nm-btn';
            btn.dataset.cost = upgCost;
            btn.disabled = bits < upgCost;
            btn.innerHTML = `<span>Améliorer Niv.${selectedNode.level + 1}</span><span>${upgCost} bits</span>`;
            btn.onclick = () => {
                if (bits >= upgCost) {
                    bits -= upgCost;
                    selectedNode.upgrade(null, upgCost);
                    if (selectedNode.type === 'pylon') network.refreshWallMaxHp(selectedNode);
                    saveGame();
                    renderNodeMenu();
                    updateUI();
                }
            };
            nmActions.appendChild(btn);
        }
    }

    // 2. Réparer
    if (selectedNode.hp < selectedNode.maxHp) {
        const missing = selectedNode.maxHp - selectedNode.hp;
        const repairCost = Math.max(5, Math.ceil(missing * 0.25));
        const btn = document.createElement('button');
        btn.className = 'nm-btn';
        btn.dataset.cost = repairCost;
        btn.disabled = bits < repairCost;
        btn.innerHTML = `<span>Réparer</span><span>${repairCost} bits</span>`;
        btn.onclick = () => {
            if (bits >= repairCost) {
                bits -= repairCost;
                selectedNode.hp = selectedNode.maxHp;
                saveGame();
                renderNodeMenu();
                updateUI();
            }
        };
        nmActions.appendChild(btn);
    }

    // 3. Démanteler
    if (selectedNode.type !== 'core') {
        const refundRatio = 0.5 + (skills.recycle || 0) * 0.25;
        const refund = Math.floor((selectedNode.investedBits || base.baseCost) * refundRatio);
        const btn = document.createElement('button');
        btn.className = 'nm-btn danger';
        btn.innerHTML = `<span>Démanteler (${Math.round(refundRatio * 100)}%)</span><span>+${refund} bits</span>`;
        btn.onclick = () => {
            bits += refund;
            network.removeNode(selectedNode);
            closeNodeMenu();
            saveGame();
            updateUI();
        };
        nmActions.appendChild(btn);
    }

    updateNodeMenuState();
}

// --- Prestige Game Over ---
function renderPrestigeShop() {
    goShardsTotal.textContent = `${meta.shards} ✦`;
    prestigeList.innerHTML = '';

    for (const item of CONFIG.PRESTIGE) {
        const lvl = meta.upgrades[item.id] || 0;
        const cost = Math.floor(item.baseCost * Math.pow(item.scale, lvl));
        const btn = document.createElement('button');
        btn.className = 'prestige-btn';
        btn.disabled = meta.shards < cost;
        btn.innerHTML = `
            <span class="p-title">${item.name}</span>
            <span class="p-sub"><span>Niv. ${lvl}</span><span class="neon-purple">${cost} ✦</span></span>
        `;
        btn.onclick = () => {
            if (meta.shards >= cost) {
                meta.shards -= cost;
                meta.upgrades[item.id] = lvl + 1;
                saveMeta();
                renderPrestigeShop();
            }
        };
        prestigeList.appendChild(btn);
    }
}

// --- Sauvegarde ---
function saveGame() {
    if (isGameOver || !network) return;
    const data = {
        bits, kills, elapsedTime, counts,
        wave, phase, compileTimer, waveQueue, waveAngles,
        skillPoints, skills, seenEnemies,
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
        skills = data.skills || {};
        skillPoints = data.skillPoints || 0;
        seenEnemies = data.seenEnemies || ['hunter'];
        network = new NetworkManager(meta.upgrades, skills);
        network.deserialize(data.network);
        bits = data.bits;
        kills = data.kills;
        elapsedTime = data.elapsedTime;
        wave = data.wave || 1;
        phase = data.phase || 'compilation';
        compileTimer = data.compileTimer ?? getCompileDuration(wave);
        waveQueue = data.waveQueue || [];
        waveAngles = data.waveAngles || [0];
        counts = Object.assign({ turret: 0, tesla: 0, generator: 0, repair: 0, pylon: 0 }, data.counts);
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
    if (isPaused) {
        closeNodeMenu();
        saveGame();
    }
}

function initGame(forceNew = false) {
    enemies = [];
    projectiles = [];
    bolts = [];
    particles = [];
    spawnTimer = 0.5;
    saveTimer = 0;
    camera = { x: 0, y: 0, zoom: 1.0, dragging: false, lastX: 0, lastY: 0 };
    isGameOver = false;
    isPaused = false;
    closeNodeMenu();
    closeLabo();
    btnPause.textContent = '⏸';
    pauseBanner.classList.add('hidden');
    gameOverScreen.classList.add('hidden');

    if (!forceNew && loadGame()) {
        updateUI();
        return;
    }

    clearSave();
    skills = {};
    skillPoints = 0;
    seenEnemies = ['hunter'];
    network = new NetworkManager(meta.upgrades, skills);
    bits = CONFIG.START_BITS;
    kills = 0;
    elapsedTime = 0;
    wave = 1;
    counts = { turret: 0, tesla: 0, generator: 0, repair: 0, pylon: 0 };
    prepareWave(1);
    updateUI();
}

// --- Événements ---
btnPause.addEventListener('click', (e) => { e.stopPropagation(); setPaused(!isPaused); });
btnSkipPhase.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!isPaused && phase === 'compilation') {
        const bonus = Math.max(2, Math.floor(compileTimer * 0.6));
        startIntrusion(bonus);
    }
});

btnLabo.addEventListener('click', (e) => { e.stopPropagation(); openLabo(); });
document.getElementById('btn-close-labo').addEventListener('click', closeLabo);
laboModal.addEventListener('click', (e) => { if (e.target === laboModal) closeLabo(); });

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => openLabo(btn.dataset.tab));
});

window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
        e.preventDefault();
        if (isGameOver) return;
        if (laboModal.classList.contains('hidden')) openLabo();
        else closeLabo();
    } else if (e.key === 'Escape') {
        closeLabo();
        closeNodeMenu();
    }
});

document.getElementById('nm-close').addEventListener('click', (e) => { e.stopPropagation(); closeNodeMenu(); });
nodeMenu.addEventListener('click', (e) => e.stopPropagation());

buildBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const type = btn.dataset.type;
        if (!isStructureUnlocked(type)) {
            openLabo('skills');
            return;
        }
        buildBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedType = type;
        closeNodeMenu();
    });
});

document.getElementById('btn-restart').addEventListener('click', () => initGame(true));

// Zoom molette & Pan clic droit
canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    camera.zoom = Math.min(1.5, Math.max(0.45, camera.zoom * factor));
    if (selectedNode) openNodeMenu(selectedNode);
}, { passive: false });

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) {
        camera.dragging = true;
        camera.lastX = e.clientX;
        camera.lastY = e.clientY;
    }
});

window.addEventListener('mouseup', () => { camera.dragging = false; });

canvas.addEventListener('mousemove', (e) => {
    if (camera.dragging) {
        camera.x += e.clientX - camera.lastX;
        camera.y += e.clientY - camera.lastY;
        camera.lastX = e.clientX;
        camera.lastY = e.clientY;
        if (selectedNode) openNodeMenu(selectedNode);
    }
    const world = screenToWorld(e.clientX, e.clientY);
    mouse.x = world.x;
    mouse.y = world.y;
    mouse.inside = true;
});

canvas.addEventListener('mouseleave', () => { mouse.inside = false; });

canvas.addEventListener('click', (e) => {
    if (isGameOver || isPaused || !laboModal.classList.contains('hidden')) return;
    const world = screenToWorld(e.clientX, e.clientY);

    const clickedNode = network.getNodeAt(world.x, world.y);
    if (clickedNode) {
        openNodeMenu(clickedNode);
        return;
    }

    if (selectedNode) {
        closeNodeMenu();
        return;
    }

    if (!isStructureUnlocked(selectedType)) return;
    const cost = getCost(selectedType);
    if (bits < cost || !hasEnoughEnergy(selectedType)) return;

    if (network.addNode(world.x, world.y, selectedType, cost)) {
        bits -= cost;
        counts[selectedType]++;
        for (let i = 0; i < 8; i++) {
            particles.push(new Particle(world.x, world.y, CONFIG.STRUCTURES[selectedType].color));
        }
        updateUI();
        saveGame();
    }
});

function spawnFromWaveQueue() {
    if (waveQueue.length === 0) return;
    const type = waveQueue.shift();
    if (!seenEnemies.includes(type)) seenEnemies.push(type);

    const sectorAngle = waveAngles[Math.floor(Math.random() * waveAngles.length)];
    const spread = (Math.random() - 0.5) * 0.55; // Cône d'attaque autour du secteur annoncé
    const angle = sectorAngle + spread;
    const dist = (Math.hypot(canvas.width / 2, canvas.height / 2) / camera.zoom) + 80;

    enemies.push(new Enemy(Math.cos(angle) * dist, Math.sin(angle) * dist, wave, type));
}

function applyDamageToEnemy(enemy, rawDamage) {
    let dmg = rawDamage;
    if (enemy.armored && (skills.piercing || 0) > 0) {
        dmg *= (1 + skills.piercing * 0.25);
    }
    enemy.hp -= dmg;
}

function killEnemy(index) {
    const e = enemies[index];
    const bitsMult = 1 + (meta.upgrades.bits || 0) * 0.10;
    bits += e.reward * bitsMult;
    kills++;
    for (let k = 0; k < 6; k++) particles.push(new Particle(e.x, e.y, e.color));
    enemies.splice(index, 1);
}

function update(dt) {
    if (isGameOver || isPaused) return;

    elapsedTime += dt;
    const isCompilation = (phase === 'compilation');
    network.update(dt, enemies, isCompilation);

    saveTimer += dt;
    if (saveTimer >= 5) {
        saveGame();
        saveTimer = 0;
    }

    // Gestion du cycle Compilation / Intrusion
    if (phase === 'compilation') {
        compileTimer -= dt;
        if (compileTimer <= 0) {
            startIntrusion(0);
        }
    } else if (phase === 'intrusion') {
        if (waveQueue.length > 0) {
            spawnTimer -= dt;
            if (spawnTimer <= 0) {
                spawnFromWaveQueue();
                spawnTimer = Math.max(0.28, 1.15 - wave * 0.04);
            }
        } else if (enemies.length === 0) {
            // Fin de vague -> récompense +1 Point Système et nouvelle Compilation
            skillPoints++;
            wave++;
            prepareWave(wave);
            saveGame();
        }
    }

    // Tir automatique
    const energy = network.getEnergyStats();
    const fireRateMult = energy.overloaded ? 0.5 : 1.0;

    for (const node of network.nodes) {
        if (!node.powered) continue;
        const eff = node.getEffectiveStats(meta.upgrades, skills);
        if (!eff.fireRate) continue;

        node.fireCooldown -= dt;
        if (node.fireCooldown <= 0) {
            let closest = null;
            let minDist = eff.range;

            for (const e of enemies) {
                const d = Math.hypot(e.x - node.x, e.y - node.y);
                if (d < minDist) {
                    minDist = d;
                    closest = e;
                }
            }

            if (closest) {
                if (node.type === 'tesla') {
                    const hit = [closest];
                    const pts = [{ x: node.x, y: node.y }, { x: closest.x, y: closest.y }];
                    let curr = closest;

                    for (let c = 1; c < eff.chainCount; c++) {
                        let next = null;
                        let bestD = eff.chainRange;
                        for (const e of enemies) {
                            if (hit.includes(e)) continue;
                            const d = Math.hypot(e.x - curr.x, e.y - curr.y);
                            if (d < bestD) { bestD = d; next = e; }
                        }
                        if (!next) break;
                        hit.push(next);
                        pts.push({ x: next.x, y: next.y });
                        curr = next;
                    }

                    bolts.push(new LightningBolt(pts, eff.color));
                    for (const target of hit) {
                        applyDamageToEnemy(target, eff.damage);
                        particles.push(new Particle(target.x, target.y, eff.color));
                    }
                    for (let j = enemies.length - 1; j >= 0; j--) {
                        if (enemies[j].hp <= 0) killEnemy(j);
                    }
                } else {
                    const isRailgun = node.spec === 'railgun';
                    projectiles.push(new Projectile(
                        node.x, node.y, closest, eff.damage, eff.color,
                        isRailgun ? 860 : 540, isRailgun ? 5 : 3
                    ));
                }
                node.fireCooldown = 1 / (eff.fireRate * fireRateMult);
            }
        }
    }

    // Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.update(dt);
        if (p.life <= 0) { projectiles.splice(i, 1); continue; }
        for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + 5) {
                applyDamageToEnemy(e, p.damage);
                particles.push(new Particle(p.x, p.y, p.color));
                projectiles.splice(i, 1);
                if (e.hp <= 0) killEnemy(j);
                break;
            }
        }
    }

    // Éclairs Tesla
    for (let i = bolts.length - 1; i >= 0; i--) {
        bolts[i].update(dt);
        if (bolts[i].life <= 0) bolts.splice(i, 1);
    }

    // Ennemis & Câbles Haute Tension
    const voltageDmg = (skills.voltage || 0) * 12;

    for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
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
                    if (link.powered && voltageDmg > 0) {
                        e.hp -= voltageDmg * dt;
                    }
                    blocked = true;
                    break;
                }
            }
        }

        if (e.hp <= 0) {
            killEnemy(i);
            continue;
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
        closeNodeMenu();
        closeLabo();
        clearSave();
        const gained = Math.max(1, Math.floor(wave * 1.5 + kills / 12));
        meta.shards += gained;
        saveMeta();

        const mins = String(Math.floor(elapsedTime / 60)).padStart(2, '0');
        const secs = String(Math.floor(elapsedTime % 60)).padStart(2, '0');
        goWave.textContent = wave;
        goKills.textContent = kills;
        goTime.textContent = `${mins}:${secs}`;
        goShardsGained.textContent = `+${gained} ✦`;
        renderPrestigeShop();
        gameOverScreen.classList.remove('hidden');
    }

    updateUI();
}

// Radar périphérique indiquant les secteurs de la prochaine vague
function drawRadarIndicators() {
    if (!waveAngles || waveAngles.length === 0) return;
    const cx = canvas.width / 2 + camera.x;
    const cy = canvas.height / 2 + camera.y;
    const radius = Math.min(canvas.width, canvas.height) * 0.43;

    ctx.save();
    for (const angle of waveAngles) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, angle - 0.28, angle + 0.28);
        ctx.strokeStyle = phase === 'compilation' ? 'rgba(255, 42, 85, 0.75)' : 'rgba(255, 42, 85, 0.25)';
        ctx.shadowColor = '#ff2a55';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 4;
        ctx.stroke();

        // Flèche directionnelle sur le radar
        const tx = cx + Math.cos(angle) * (radius - 12);
        const ty = cy + Math.sin(angle) * (radius - 12);
        ctx.fillStyle = '#ff2a55';
        ctx.beginPath();
        ctx.arc(tx, ty, 4, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function drawPreview() {
    if (!mouse.inside || isGameOver || isPaused || selectedNode || !laboModal.classList.contains('hidden')) return;
    if (network.getNodeAt(mouse.x, mouse.y)) return;
    if (!isStructureUnlocked(selectedType)) return;

    const connections = network.getValidConnections(mouse.x, mouse.y);
    const canAfford = bits >= getCost(selectedType);
    const enoughEnergy = hasEnoughEnergy(selectedType);
    const isValid = connections !== null && canAfford && enoughEnergy;
    const stats = CONFIG.STRUCTURES[selectedType];

    ctx.save();
    if (connections) {
        ctx.setLineDash([6, 6]);
        if (isValid) {
            ctx.strokeStyle = selectedType === 'generator' ? 'rgba(255, 183, 3, 0.85)'
                : selectedType === 'repair' ? 'rgba(52, 211, 153, 0.85)'
                : 'rgba(0, 243, 255, 0.7)';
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
    ctx.translate(canvas.width / 2 + camera.x, canvas.height / 2 + camera.y);
    ctx.scale(camera.zoom, camera.zoom);

    // Grille de fond
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1 / camera.zoom;
    const step = 60;
    const halfW = (canvas.width / 2 + Math.abs(camera.x)) / camera.zoom + step;
    const halfH = (canvas.height / 2 + Math.abs(camera.y)) / camera.zoom + step;
    const startX = Math.floor(-halfW / step) * step;
    const startY = Math.floor(-halfH / step) * step;

    for (let x = startX; x < halfW; x += step) {
        ctx.beginPath(); ctx.moveTo(x, -halfH); ctx.lineTo(x, halfH); ctx.stroke();
    }
    for (let y = startY; y < halfH; y += step) {
        ctx.beginPath(); ctx.moveTo(-halfW, y); ctx.lineTo(halfW, y); ctx.stroke();
    }

    network.draw(ctx, selectedNode);
    drawPreview();
    enemies.forEach(e => e.draw(ctx));
    projectiles.forEach(p => p.draw(ctx));
    bolts.forEach(b => b.draw(ctx));
    particles.forEach(p => p.draw(ctx));

    ctx.restore();

    drawRadarIndicators();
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