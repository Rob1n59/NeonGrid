import { CONFIG } from './config.js';

export class Enemy {
    constructor(x, y, difficulty, type = 'hunter') {
        const stats = CONFIG.ENEMIES[type] || CONFIG.ENEMIES.hunter;
        this.type = type;
        this.x = x;
        this.y = y;
        this.radius = stats.radius;
        this.maxHp = stats.baseHp + difficulty * stats.hpScale;
        this.hp = this.maxHp;
        this.speed = stats.baseSpeed + Math.min(55, difficulty * stats.speedScale);
        this.damage = stats.baseDamage + difficulty * stats.damageScale;
        this.reward = stats.reward + Math.floor(difficulty * 1.2);
        this.color = stats.color;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        const angle = Math.atan2(-this.y, -this.x);
        ctx.rotate(angle);

        ctx.strokeStyle = this.color;
        ctx.fillStyle = '#14050c';
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2;

        if (this.type === 'breaker') {
            // Carré massif pour le Briseur
            const r = this.radius;
            ctx.fillRect(-r, -r, r * 2, r * 2);
            ctx.strokeRect(-r, -r, r * 2, r * 2);
        } else if (this.type === 'scout') {
            // Flèche fine pour l'Éclaireur
            ctx.beginPath();
            ctx.moveTo(this.radius * 1.3, 0);
            ctx.lineTo(-this.radius, -this.radius * 0.6);
            ctx.lineTo(-this.radius * 0.4, 0);
            ctx.lineTo(-this.radius, this.radius * 0.6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else {
            // Triangle classique pour le Chasseur
            ctx.beginPath();
            ctx.moveTo(this.radius, 0);
            ctx.lineTo(-this.radius, -this.radius * 0.75);
            ctx.lineTo(-this.radius, this.radius * 0.75);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }

    serialize() {
        return {
            type: this.type,
            x: this.x,
            y: this.y,
            hp: this.hp,
            maxHp: this.maxHp,
            speed: this.speed,
            damage: this.damage,
            reward: this.reward,
            radius: this.radius,
            color: this.color
        };
    }

    static deserialize(data) {
        const e = new Enemy(data.x, data.y, 1, data.type || 'hunter');
        Object.assign(e, data);
        return e;
    }
}

export class Projectile {
    constructor(x, y, target, damage, color) {
        this.x = x;
        this.y = y;
        const angle = Math.atan2(target.y - y, target.x - x);
        this.vx = Math.cos(angle) * 520;
        this.vy = Math.sin(angle) * 520;
        this.damage = damage;
        this.color = color;
        this.life = 1.2;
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
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x - this.vx * 0.025, this.y - this.vy * 0.025);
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