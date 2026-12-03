export class Enemy {
    constructor(x, y, difficulty) {
        this.x = x;
        this.y = y;
        this.radius = 8 + Math.min(6, difficulty * 0.4);
        this.maxHp = 22 + difficulty * 10;
        this.hp = this.maxHp;
        this.speed = 48 + Math.min(45, difficulty * 3);
        this.damage = 14 + difficulty * 2; // Dégâts par seconde au contact
        this.reward = 5 + Math.floor(difficulty * 1.5);
        this.color = '#ff2a55';
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        const angle = Math.atan2(-this.y, -this.x);
        ctx.rotate(angle);

        ctx.strokeStyle = this.color;
        ctx.fillStyle = '#1a050b';
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2;

        // Triangle pointé vers le centre
        ctx.beginPath();
        ctx.moveTo(this.radius, 0);
        ctx.lineTo(-this.radius, -this.radius * 0.75);
        ctx.lineTo(-this.radius, this.radius * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    serialize() {
        return {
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
        const e = new Enemy(data.x, data.y, 1);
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