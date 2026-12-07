import { CONFIG } from './config.js';

export class Node {
    constructor(x, y, type, investedBits = 0) {
        const stats = CONFIG.STRUCTURES[type];
        this.x = x;
        this.y = y;
        this.type = type;
        this.level = 1;
        this.spec = null;
        this.investedBits = investedBits;
        this.radius = stats.radius;
        this.color = stats.color;
        this.maxHp = stats.hp;
        this.hp = stats.hp;
        this.shield = 0;
        this.maxShield = 0;
        this.powered = (type === 'core');
        this.fireCooldown = 0;
    }

    getEffectiveStats(prestige = {}, skills = {}) {
        const base = CONFIG.STRUCTURES[this.type];
        const lvlMult = 1 + (this.level - 1) * 0.45;
        const dmgBonus = 1 + (prestige.dmg || 0) * 0.10 + (skills.piercing || 0) * 0.15;

        let damage = (base.damage || 0) * lvlMult * dmgBonus;
        let fireRate = (base.fireRate || 0) * (1 + (this.level - 1) * 0.2);
        let range = (base.range || 0) * (1 + (this.level - 1) * 0.12);
        let color = base.color;

        if (this.type === 'turret' && this.spec && CONFIG.TURRET_SPECS[this.spec]) {
            const sp = CONFIG.TURRET_SPECS[this.spec];
            damage *= sp.damageMult;
            fireRate *= sp.fireRateMult;
            range *= sp.rangeMult;
            color = sp.color;
        }

        const energyProvide = base.energyProvide
            ? base.energyProvide + (this.level - 1) * (this.type === 'generator' ? 8 : 4)
            : 0;

        return {
            damage,
            fireRate,
            range,
            color,
            energyProvide,
            energyCost: base.energyCost || 0,
            shieldBonus: (base.shieldBonus || 0) * lvlMult,
            shieldRegen: (base.shieldRegen || 0) * lvlMult,
            repairRate: (base.repairRate || 0) * lvlMult,
            chainCount: (base.chainCount || 0) + (this.level - 1),
            chainRange: base.chainRange || 0,
            coreRegen: this.type === 'core' ? (this.level - 1) * 3.5 : 0
        };
    }

    upgrade(spec = null, cost = 0) {
        if (this.level >= 3) return;
        this.level++;
        if (spec) this.spec = spec;
        this.investedBits += cost;
        const baseHp = CONFIG.STRUCTURES[this.type].hp;
        const newMax = Math.floor(baseHp * (1 + (this.level - 1) * 0.4));
        this.hp += (newMax - this.maxHp);
        this.maxHp = newMax;
        if (this.spec && CONFIG.TURRET_SPECS[this.spec]) {
            this.color = CONFIG.TURRET_SPECS[this.spec].color;
        }
    }

    takeDamage(amount) {
        if (this.shield > 0) {
            const absorbed = Math.min(this.shield, amount);
            this.shield -= absorbed;
            amount -= absorbed;
        }
        this.hp -= amount;
    }
}

export class Link {
    constructor(nodeA, nodeB, wallHpMult = 1) {
        this.a = nodeA;
        this.b = nodeB;
        this.maxHp = Math.floor(CONFIG.WALL.HP * wallHpMult);
        this.hp = this.maxHp;
        this.shield = 0;
        this.maxShield = 0;
        this.powered = false;
        this.pulseOffset = Math.random();
    }

    takeDamage(amount) {
        if (this.shield > 0) {
            const absorbed = Math.min(this.shield, amount);
            this.shield -= absorbed;
            amount -= absorbed;
        }
        this.hp -= amount;
    }
}

export class NetworkManager {
    constructor(prestige = {}, skills = {}) {
        this.prestige = prestige;
        this.skills = skills;
        this.nodes = [];
        this.links = [];
        this.core = new Node(0, 0, 'core');
        this.nodes.push(this.core);
    }

    getMaxLinkDist() {
        return CONFIG.BASE_MAX_LINK_DIST * (1 + (this.skills.range || 0) * 0.2);
    }

    getMaxLinksPerNode() {
        return CONFIG.BASE_MAX_LINKS_PER_NODE + (this.skills.mesh || 0);
    }

    getWallHpMult(nodeA, nodeB) {
        let mult = 1 + (this.prestige.wall || 0) * 0.15;
        if (nodeA.type === 'pylon') mult += (nodeA.level - 1) * 0.35;
        if (nodeB.type === 'pylon') mult += (nodeB.level - 1) * 0.35;
        return mult;
    }

    getEnergyStats() {
        let max = (this.prestige.energy || 0) * 4 + (this.skills.capacitor || 0) * 6;
        let used = 0;
        for (const node of this.nodes) {
            const eff = node.getEffectiveStats(this.prestige, this.skills);
            if (node.powered && eff.energyProvide) max += eff.energyProvide;
            if (eff.energyCost) used += eff.energyCost;
        }
        return { used, max, overloaded: used > max };
    }

    getNodeAt(x, y) {
        for (const node of this.nodes) {
            if (Math.hypot(node.x - x, node.y - y) <= node.radius + 8) {
                return node;
            }
        }
        return null;
    }

    getValidConnections(x, y) {
        let tooClose = false;
        const candidates = [];
        const maxDist = this.getMaxLinkDist();

        for (const node of this.nodes) {
            const dist = Math.hypot(node.x - x, node.y - y);
            if (dist < CONFIG.MIN_NODE_DIST) {
                tooClose = true;
                break;
            }
            if (dist <= maxDist) {
                candidates.push({ node, dist });
            }
        }

        if (tooClose || candidates.length === 0) return null;

        candidates.sort((a, b) => a.dist - b.dist);
        return candidates.slice(0, this.getMaxLinksPerNode()).map(c => c.node);
    }

    addNode(x, y, type, cost = 0) {
        const connections = this.getValidConnections(x, y);
        if (!connections) return false;

        const newNode = new Node(x, y, type, cost);
        this.nodes.push(newNode);

        for (const target of connections) {
            this.links.push(new Link(newNode, target, this.getWallHpMult(newNode, target)));
        }

        this.recalculatePower();
        return true;
    }

    removeNode(node) {
        if (node.type === 'core') return;
        this.links = this.links.filter(l => l.a !== node && l.b !== node);
        const idx = this.nodes.indexOf(node);
        if (idx !== -1) this.nodes.splice(idx, 1);
        this.recalculatePower();
    }

    refreshWallMaxHp(node) {
        for (const link of this.links) {
            if (link.a === node || link.b === node) {
                const newMax = Math.floor(CONFIG.WALL.HP * this.getWallHpMult(link.a, link.b));
                if (newMax > link.maxHp) {
                    link.hp += (newMax - link.maxHp);
                    link.maxHp = newMax;
                }
            }
        }
    }

    recalculatePower() {
        for (const n of this.nodes) n.powered = false;
        for (const l of this.links) l.powered = false;

        const visited = new Set([this.core]);
        const queue = [this.core];
        this.core.powered = true;

        while (queue.length > 0) {
            const current = queue.shift();
            for (const link of this.links) {
                let neighbor = null;
                if (link.a === current) neighbor = link.b;
                else if (link.b === current) neighbor = link.a;

                if (neighbor) {
                    link.powered = true;
                    if (!visited.has(neighbor)) {
                        visited.add(neighbor);
                        neighbor.powered = true;
                        queue.push(neighbor);
                    }
                }
            }
        }
    }

    isSuppressedByBoss(x, y, enemies) {
        for (const e of enemies) {
            if (e.auraRadius > 0 && Math.hypot(e.x - x, e.y - y) <= e.auraRadius) {
                return true;
            }
        }
        return false;
    }

    update(dt, enemies = [], isCompilation = false) {
        let networkChanged = false;

        // Régénération douce pendant la Compilation
        const compileHealRate = isCompilation ? (2.5 + (this.skills.autosolder || 0) * 4.5) * dt : 0;

        for (let i = this.links.length - 1; i >= 0; i--) {
            const link = this.links[i];
            if (link.hp <= 0) {
                this.links.splice(i, 1);
                networkChanged = true;
                continue;
            }
            if (compileHealRate > 0 && link.powered && link.hp < link.maxHp) {
                link.hp = Math.min(link.maxHp, link.hp + compileHealRate);
            }
            link.pulseOffset = (link.pulseOffset + dt * 0.6) % 1;
        }

        for (let i = this.nodes.length - 1; i >= 0; i--) {
            const node = this.nodes[i];
            if (node.hp <= 0 && node.type !== 'core') {
                this.links = this.links.filter(l => l.a !== node && l.b !== node);
                this.nodes.splice(i, 1);
                networkChanged = true;
                continue;
            }
            if (compileHealRate > 0 && node.powered && node.hp < node.maxHp) {
                node.hp = Math.min(node.maxHp, node.hp + compileHealRate);
            }
        }

        if (networkChanged) this.recalculatePower();

        const coreEff = this.core.getEffectiveStats(this.prestige, this.skills);
        if (coreEff.coreRegen > 0 && this.core.hp < this.core.maxHp) {
            this.core.hp = Math.min(this.core.maxHp, this.core.hp + coreEff.coreRegen * dt);
        }

        // Boucliers locaux & Soin local
        const nodeMaxShield = new Map();
        const nodeRegen = new Map();
        const linkMaxShield = new Map();
        const linkRegen = new Map();

        for (const node of this.nodes) {
            if (!node.powered) continue;
            const eff = node.getEffectiveStats(this.prestige, this.skills);

            if (node.type === 'generator') {
                nodeMaxShield.set(node, (nodeMaxShield.get(node) || 0) + eff.shieldBonus);
                nodeRegen.set(node, (nodeRegen.get(node) || 0) + eff.shieldRegen);

                for (const link of this.links) {
                    if (link.a === node || link.b === node) {
                        linkMaxShield.set(link, (linkMaxShield.get(link) || 0) + eff.shieldBonus);
                        linkRegen.set(link, (linkRegen.get(link) || 0) + eff.shieldRegen);
                        const nb = (link.a === node) ? link.b : link.a;
                        nodeMaxShield.set(nb, (nodeMaxShield.get(nb) || 0) + eff.shieldBonus);
                        nodeRegen.set(nb, (nodeRegen.get(nb) || 0) + eff.shieldRegen);
                    }
                }
            } else if (node.type === 'repair') {
                const heal = eff.repairRate * dt;
                if (node.hp < node.maxHp) node.hp = Math.min(node.maxHp, node.hp + heal);
                for (const link of this.links) {
                    if (link.a === node || link.b === node) {
                        if (link.hp < link.maxHp) link.hp = Math.min(link.maxHp, link.hp + heal);
                        const nb = (link.a === node) ? link.b : link.a;
                        if (nb.hp < nb.maxHp) nb.hp = Math.min(nb.maxHp, nb.hp + heal);
                    }
                }
            }
        }

        for (const node of this.nodes) {
            const suppressed = this.isSuppressedByBoss(node.x, node.y, enemies);
            node.maxShield = (node.powered && !suppressed) ? (nodeMaxShield.get(node) || 0) : 0;
            if (node.maxShield === 0) node.shield = 0;
            else if (node.shield < node.maxShield) node.shield = Math.min(node.maxShield, node.shield + (nodeRegen.get(node) || 0) * dt);
            else if (node.shield > node.maxShield) node.shield = node.maxShield;
        }

        for (const link of this.links) {
            const mx = (link.a.x + link.b.x) / 2;
            const my = (link.a.y + link.b.y) / 2;
            const suppressed = this.isSuppressedByBoss(mx, my, enemies);
            link.maxShield = (link.powered && !suppressed) ? (linkMaxShield.get(link) || 0) : 0;
            if (link.maxShield === 0) link.shield = 0;
            else if (link.shield < link.maxShield) link.shield = Math.min(link.maxShield, link.shield + (linkRegen.get(link) || 0) * dt);
            else if (link.shield > link.maxShield) link.shield = link.maxShield;
        }
    }

    draw(ctx, selectedNode = null) {
        const highVoltage = (this.skills.voltage || 0) > 0;

        // 1. Murs
        for (const link of this.links) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(link.a.x, link.a.y);
            ctx.lineTo(link.b.x, link.b.y);

            if (link.powered) {
                ctx.strokeStyle = link.shield > 0 ? '#ffb703' : (highVoltage ? '#38bdf8' : CONFIG.WALL.COLOR);
                ctx.shadowColor = ctx.strokeStyle;
                ctx.shadowBlur = 10;
                ctx.lineWidth = link.shield > 0 ? 4 : 3;
            } else {
                ctx.strokeStyle = CONFIG.WALL.OFFLINE_COLOR;
                ctx.lineWidth = 2;
            }
            ctx.stroke();

            if (link.powered) {
                const px = link.a.x + (link.b.x - link.a.x) * link.pulseOffset;
                const py = link.a.y + (link.b.y - link.a.y) * link.pulseOffset;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(px, py, 2.5, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        // 2. Structures
        for (const node of this.nodes) {
            ctx.save();
            const color = node.powered ? node.color : '#475569';
            ctx.strokeStyle = color;
            ctx.fillStyle = '#07090e';
            ctx.lineWidth = 3;

            if (node.powered) {
                ctx.shadowColor = color;
                ctx.shadowBlur = 14;
            }

            if (node.type === 'core') {
                const s = node.radius;
                ctx.fillRect(node.x - s, node.y - s, s * 2, s * 2);
                ctx.strokeRect(node.x - s, node.y - s, s * 2, s * 2);
            } else if (node.type === 'generator') {
                const r = node.radius;
                ctx.beginPath();
                ctx.moveTo(node.x, node.y - r);
                ctx.lineTo(node.x + r, node.y);
                ctx.lineTo(node.x, node.y + r);
                ctx.lineTo(node.x - r, node.y);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            } else if (node.type === 'tesla') {
                ctx.beginPath();
                for (let i = 0; i < 6; i++) {
                    const a = (Math.PI / 3) * i - Math.PI / 6;
                    const px = node.x + Math.cos(a) * node.radius;
                    const py = node.y + Math.sin(a) * node.radius;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            } else {
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                if (node.type === 'repair') {
                    ctx.beginPath();
                    ctx.moveTo(node.x - 5, node.y); ctx.lineTo(node.x + 5, node.y);
                    ctx.moveTo(node.x, node.y - 5); ctx.lineTo(node.x, node.y + 5);
                    ctx.lineWidth = 2;
                    ctx.stroke();
                }
            }

            if (node.level > 1) {
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#ffffff';
                for (let i = 0; i < node.level - 1; i++) {
                    const offset = (i - (node.level - 2) / 2) * 7;
                    ctx.beginPath();
                    ctx.arc(node.x + offset, node.y - node.radius - 6, 2.5, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            if (node.shield > 0) {
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.radius + 6, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255, 183, 3, 0.65)';
                ctx.lineWidth = 2;
                ctx.shadowBlur = 0;
                ctx.stroke();
            }

            if (node === selectedNode) {
                const eff = node.getEffectiveStats(this.prestige, this.skills);
                ctx.shadowBlur = 0;
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([4, 4]);
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.radius + 11, 0, Math.PI * 2);
                ctx.stroke();

                if (eff.range > 0) {
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
                    ctx.beginPath();
                    ctx.arc(node.x, node.y, eff.range, 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.setLineDash([]);
            }

            if (node.hp < node.maxHp) {
                const w = 26;
                const ratio = Math.max(0, node.hp / node.maxHp);
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(node.x - w / 2, node.y + node.radius + 8, w, 4);
                ctx.fillStyle = '#ff2a55';
                ctx.fillRect(node.x - w / 2, node.y + node.radius + 8, w * ratio, 4);
            }
            ctx.restore();
        }
    }

    serialize() {
        return {
            nodes: this.nodes.map(n => ({
                x: n.x, y: n.y, type: n.type, level: n.level, spec: n.spec,
                investedBits: n.investedBits, hp: n.hp, maxHp: n.maxHp, shield: n.shield
            })),
            links: this.links.map(l => ({
                aIndex: this.nodes.indexOf(l.a),
                bIndex: this.nodes.indexOf(l.b),
                hp: l.hp, maxHp: l.maxHp, shield: l.shield
            }))
        };
    }

    deserialize(data) {
        this.nodes = [];
        this.links = [];

        for (const nData of data.nodes) {
            const node = new Node(nData.x, nData.y, nData.type, nData.investedBits || 0);
            node.level = nData.level || 1;
            node.spec = nData.spec || null;
            node.maxHp = nData.maxHp || node.maxHp;
            node.hp = nData.hp;
            node.shield = nData.shield || 0;
            if (node.spec && CONFIG.TURRET_SPECS[node.spec]) {
                node.color = CONFIG.TURRET_SPECS[node.spec].color;
            }
            this.nodes.push(node);
            if (node.type === 'core') this.core = node;
        }

        for (const lData of data.links) {
            const nodeA = this.nodes[lData.aIndex];
            const nodeB = this.nodes[lData.bIndex];
            if (nodeA && nodeB) {
                const link = new Link(nodeA, nodeB);
                link.maxHp = lData.maxHp || link.maxHp;
                link.hp = lData.hp;
                link.shield = lData.shield || 0;
                this.links.push(link);
            }
        }

        this.recalculatePower();
    }
}

export function distToSegment(px, py, x1, y1, x2, y2) {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}