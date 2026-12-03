import { CONFIG } from './config.js';

export class Node {
    constructor(x, y, type) {
        const stats = CONFIG.STRUCTURES[type];
        this.x = x;
        this.y = y;
        this.type = type;
        this.radius = stats.radius;
        this.color = stats.color;
        this.maxHp = stats.hp;
        this.hp = stats.hp;
        this.shield = 0;
        this.maxShield = 0;
        this.powered = (type === 'core');
        this.fireCooldown = 0;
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
    constructor(nodeA, nodeB) {
        this.a = nodeA;
        this.b = nodeB;
        this.maxHp = CONFIG.WALL.HP;
        this.hp = CONFIG.WALL.HP;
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
    constructor() {
        this.nodes = [];
        this.links = [];
        this.core = new Node(0, 0, 'core');
        this.nodes.push(this.core);
    }

    // Calcule l'énergie utilisée et disponible sur tout le réseau
    getEnergyStats() {
        let max = 0;
        let used = 0;
        for (const node of this.nodes) {
            const stats = CONFIG.STRUCTURES[node.type];
            if (node.powered && stats.energyProvide) {
                max += stats.energyProvide;
            }
            if (stats.energyCost) {
                used += stats.energyCost;
            }
        }
        return { used, max, overloaded: used > max };
    }

    getValidConnections(x, y) {
        let tooClose = false;
        const candidates = [];

        for (const node of this.nodes) {
            const dist = Math.hypot(node.x - x, node.y - y);
            if (dist < CONFIG.MIN_NODE_DIST) {
                tooClose = true;
                break;
            }
            if (dist <= CONFIG.MAX_LINK_DIST) {
                candidates.push({ node, dist });
            }
        }

        if (tooClose || candidates.length === 0) return null;

        candidates.sort((a, b) => a.dist - b.dist);
        return candidates.slice(0, CONFIG.MAX_LINKS_PER_NODE).map(c => c.node);
    }

    addNode(x, y, type) {
        const connections = this.getValidConnections(x, y);
        if (!connections) return false;

        const newNode = new Node(x, y, type);
        this.nodes.push(newNode);

        for (const target of connections) {
            this.links.push(new Link(newNode, target));
        }

        this.recalculatePower();
        return true;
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

    update(dt) {
        let networkChanged = false;

        // 1. Nettoyage des murs détruits
        for (let i = this.links.length - 1; i >= 0; i--) {
            const link = this.links[i];
            if (link.hp <= 0) {
                this.links.splice(i, 1);
                networkChanged = true;
                continue;
            }
            link.pulseOffset = (link.pulseOffset + dt * 0.6) % 1;
        }

        // 2. Nettoyage des nœuds détruits
        for (let i = this.nodes.length - 1; i >= 0; i--) {
            const node = this.nodes[i];
            if (node.hp <= 0 && node.type !== 'core') {
                this.links = this.links.filter(l => l.a !== node && l.b !== node);
                this.nodes.splice(i, 1);
                networkChanged = true;
            }
        }

        if (networkChanged) this.recalculatePower();

        // 3. Calcul des boucliers LOCAUX (uniquement les voisins directs de chaque générateur)
        const nodeMaxShield = new Map();
        const nodeRegen = new Map();
        const linkMaxShield = new Map();
        const linkRegen = new Map();

        const genStats = CONFIG.STRUCTURES.generator;

        for (const gen of this.nodes) {
            if (gen.type !== 'generator' || !gen.powered) continue;

            // Le générateur se protège lui-même
            nodeMaxShield.set(gen, (nodeMaxShield.get(gen) || 0) + genStats.shieldBonus);
            nodeRegen.set(gen, (nodeRegen.get(gen) || 0) + genStats.shieldRegen);

            // Il protège ses murs directs et les nœuds au bout de ces murs
            for (const link of this.links) {
                if (link.a === gen || link.b === gen) {
                    linkMaxShield.set(link, (linkMaxShield.get(link) || 0) + genStats.shieldBonus);
                    linkRegen.set(link, (linkRegen.get(link) || 0) + genStats.shieldRegen);

                    const neighbor = (link.a === gen) ? link.b : link.a;
                    nodeMaxShield.set(neighbor, (nodeMaxShield.get(neighbor) || 0) + genStats.shieldBonus);
                    nodeRegen.set(neighbor, (nodeRegen.get(neighbor) || 0) + genStats.shieldRegen);
                }
            }
        }

        // Application sur les nœuds
        for (const node of this.nodes) {
            node.maxShield = node.powered ? (nodeMaxShield.get(node) || 0) : 0;
            if (node.maxShield === 0) {
                node.shield = 0;
            } else if (node.shield < node.maxShield) {
                node.shield = Math.min(node.maxShield, node.shield + (nodeRegen.get(node) || 0) * dt);
            } else if (node.shield > node.maxShield) {
                node.shield = node.maxShield;
            }
        }

        // Application sur les murs
        for (const link of this.links) {
            link.maxShield = link.powered ? (linkMaxShield.get(link) || 0) : 0;
            if (link.maxShield === 0) {
                link.shield = 0;
            } else if (link.shield < link.maxShield) {
                link.shield = Math.min(link.maxShield, link.shield + (linkRegen.get(link) || 0) * dt);
            } else if (link.shield > link.maxShield) {
                link.shield = link.maxShield;
            }
        }
    }

    draw(ctx) {
        // 1. Murs
        for (const link of this.links) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(link.a.x, link.a.y);
            ctx.lineTo(link.b.x, link.b.y);

            if (link.powered) {
                ctx.strokeStyle = link.shield > 0 ? '#ffb703' : CONFIG.WALL.COLOR;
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
            } else {
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }

            // Cercle de bouclier local actif
            if (node.shield > 0) {
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.radius + 6, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(255, 183, 3, 0.65)';
                ctx.lineWidth = 2;
                ctx.shadowBlur = 0;
                ctx.stroke();
            }

            // Barre de vie si endommagé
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
                x: n.x, y: n.y, type: n.type, hp: n.hp, shield: n.shield
            })),
            links: this.links.map(l => ({
                aIndex: this.nodes.indexOf(l.a),
                bIndex: this.nodes.indexOf(l.b),
                hp: l.hp,
                shield: l.shield
            }))
        };
    }

    deserialize(data) {
        this.nodes = [];
        this.links = [];

        for (const nData of data.nodes) {
            const node = new Node(nData.x, nData.y, nData.type);
            node.hp = nData.hp;
            node.shield = nData.shield || 0;
            this.nodes.push(node);
            if (node.type === 'core') this.core = node;
        }

        for (const lData of data.links) {
            const nodeA = this.nodes[lData.aIndex];
            const nodeB = this.nodes[lData.bIndex];
            if (nodeA && nodeB) {
                const link = new Link(nodeA, nodeB);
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