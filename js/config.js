export const CONFIG = {
    START_BITS: 50,
    MIN_NODE_DIST: 48,
    MAX_LINK_DIST: 150,
    MAX_LINKS_PER_NODE: 2,

    WALL: {
        HP: 80,
        COLOR: '#00f3ff',
        OFFLINE_COLOR: '#334155',
    },

    STRUCTURES: {
        core: {
            hp: 250,
            radius: 22,
            color: '#00ff88',
            range: 200,
            fireRate: 1.2,
            damage: 12,
            energyProvide: 10,
            energyCost: 0,
        },
        turret: {
            baseCost: 25,
            costScale: 1.15,
            hp: 70,
            radius: 14,
            color: '#00f3ff',
            range: 230,
            fireRate: 2.2,
            damage: 18,
            energyProvide: 0,
            energyCost: 4,
        },
        generator: {
            baseCost: 40,
            costScale: 1.25,
            hp: 65,
            radius: 15,
            color: '#ffb703',
            shieldBonus: 55,     // Bouclier local plus costaud
            shieldRegen: 9,      // Régénération locale/sec
            energyProvide: 12,
            energyCost: 0,
        },
        pylon: {
            baseCost: 15,
            costScale: 1.1,
            hp: 100,
            radius: 10,
            color: '#c77dff',
            energyProvide: 0,
            energyCost: 0,
        }
    },

    ENEMIES: {
        hunter: {
            color: '#ff2a55',
            baseHp: 24,
            hpScale: 12,
            baseSpeed: 54,
            speedScale: 3.5,
            baseDamage: 16,
            damageScale: 2.5,
            reward: 6,
            radius: 9,
        },
        scout: {
            color: '#ff9f1c',
            baseHp: 14,
            hpScale: 6,
            baseSpeed: 98,
            speedScale: 5,
            baseDamage: 12,
            damageScale: 2,
            reward: 5,
            radius: 7,
        },
        breaker: {
            color: '#e040fb',
            baseHp: 85,
            hpScale: 38,
            baseSpeed: 32,
            speedScale: 1.5,
            baseDamage: 32,
            damageScale: 5,
            reward: 16,
            radius: 13,
        }
    }
};