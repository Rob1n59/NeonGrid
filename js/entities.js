import { CONFIG } from './config.js';

export class Enemy {
    constructor(x, y, wave, type = 'hunter') {
        const stats = CONFIG.ENEMIES[type] || CONFIG.ENEMIES.hunter;
        this.type = type;
        this.x = x;
        this.y = y;
        this.radius = stats.radius;
        this.maxHp = stats.baseHp + (wave - 1) * stats.hpScale;
        this.hp = this.maxHp;
        this.speed = stats.baseSpeed + Math.min(48, (wave - 1) * stats.speedScale);
        this.damage = stats.baseDamage + (wave - 1) * stats.damageScale;
        this.reward = stats.reward + Math.floor((wave - 1) * 1.1);
        this.color = stats.color;
        this.armored = stats.armored || false;
        this.auraRadius = stats.auraRadius || 0;
        this.pulse = 0;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        // Aura EMP du Boss Disrupteur
        if (this.auraRadius > 0) {
            this.pulse = (this.pulse + 0.03) % 1;
            ctx.beginPath();
            ctx.arc(0, 0, this.auraRadius, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 42, 85, 0.06)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 42, 85, 0.35)';
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.setLineDash([]);
        }

        const angle = Math.atan2(-this.y, -this.x);
        ctx.rotate(angle);

        ctx.strokeStyle = this.color;
        ctx.fillStyle = '#14050c';
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.2;

        if (this.type === 'disruptor') {
            // Hexagone Boss
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = (Math.PI / 3) * i;
                const px = Math.cos(a) * this.radius;
                const py = Math.sin(a) * this.radius;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (this.type === 'breaker') {
            const r = this.radius;
            ctx.fillRect(-r, -r, r * 2, r * 2);
            ctx.strokeRect(-r, -r, r * 2, r * 2);
        } else if (this.type === 'scout') {
            ctx.beginPath();
            ctx.moveTo(this.radius * 1.3, 0);
            ctx.lineTo(-this.radius, -this.radius * 0.6);
            ctx.lineTo(-this.radius * 0.4, 0);
            ctx.lineTo(-this.radius, this.radius * 0.6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.moveTo(this.radius, 0);
            ctx.lineTo(-this.radius, -this.radius * 0.75);
            ctx.lineTo(-this.radius, this.radius * 0.75);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        ctx.restore();

        // Barre de PV pour les ennemis lourds / Boss
        if ((this.type === 'breaker' || this.type === 'disruptor') && this.hp < this.maxHp) {
            ctx.save();
            const w = this.radius * 2.2;
            const ratio = Math.max(0, this.hp / this.maxHp);
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(this.x - w / 2, this.y - this.radius - 10, w, 4);
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x - w / 2, this.y - this.radius - 10, w * ratio, 4);
            ctx.restore();
        }
    }

    serialize() {
        return {
            type: this.type, x: this.x, y: this.y,
            hp: this.hp, maxHp: this.maxHp, speed: this.speed,
            damage: this.damage, reward: this.reward,
            radius: this.radius, color: this.color,
            armored: this.armored, auraRadius: this.auraRadius
        };
    }

    static deserialize(data) {
        const e = new Enemy(data.x, data.y, 1, data.type || 'hunter');
        Object.assign(e, data);
        return e;
    }
}

export class Projectile {
    constructor(x, y, target, damage, color, speed = 540, width = 3) {
        this.x = x;
        this.y = y;
        const angle = Math.atan2(target.y - y, target.x - x);
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.damage = damage;
        this.color = color;
        this.width = width;
        this.life = 1.3;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt;
    }

    draw(ctx) {
        ctx.save();
        ctx.strokeStyle = this.color;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 8;
        ctx.lineWidth = this.width;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x - this.vx * 0.025, this.y - this.vy * 0.025);
        ctx.stroke();
        ctx.restore();
    }
}

export class LightningBolt {
    constructor(points, color = '#38bdf8') {
        this.points = points;
        this.color = color;
        this.life = 0.18;
        this.maxLife = 0.18;
    }

    update(dt) {
        this.life -= dt;
    }

    draw(ctx) {
        if (this.points.length < 2) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
        ctx.strokeStyle = this.color;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(this.points[0].x, this.points[0].y);
        for (let i = 1; i < this.points.length; i++) {
            const prev = this.points[i - 1];
            const curr = this.points[i];
            const mx = (prev.x + curr.x) / 2 + (Math.random() - 0.5) * 14;
            const my = (prev.y + curr.y) / 2 + (Math.random() - 0.5) * 14;
            ctx.lineTo(mx, my);
            ctx.lineTo(curr.x, curr.y);
        }
        ctx.stroke();
        ctx.restore();
    }
}

export class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        const angle = Math.random() * Math.PI * 2;
        const speed = 30 + Math.random() * 110;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.color = color;
        this.life = 0.3 + Math.random() * 0.25;
        this.maxLife = this.life;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt;
    }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x - 2, this.y - 2, 4, 4);
        ctx.restore();
    }
}