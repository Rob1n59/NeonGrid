export const CONFIG = {
    START_BITS: 50,
    MIN_NODE_DIST: 48,      // Distance min entre deux structures
    MAX_LINK_DIST: 150,     // Distance max pour créer un mur automatique
    MAX_LINKS_PER_NODE: 2,  // Nombre de murs créés automatiquement à la pose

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
            fireRate: 1.2,  // tirs par seconde
            damage: 12,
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
        },
        generator: {
            baseCost: 40,
            costScale: 1.25,
            hp: 60,
            radius: 15,
            color: '#ffb703',
            shieldBonus: 35,     // Bouclier max ajouté aux nœuds/murs
            shieldRegen: 6,      // Régénération de bouclier par seconde
        },
        pylon: {
            baseCost: 15,
            costScale: 1.1,
            hp: 100,
            radius: 10,
            color: '#c77dff',
        }
    }
};