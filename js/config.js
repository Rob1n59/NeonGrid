export const CONFIG = {
    START_BITS: 60,
    MIN_NODE_DIST: 48,
    BASE_MAX_LINK_DIST: 155,
    BASE_MAX_LINKS_PER_NODE: 2,

    // Durée de Compilation évolutive : 20s vague 1, +4s par vague, max 60s
    BASE_COMPILE_TIME: 20,
    COMPILE_TIME_STEP: 4,
    MAX_COMPILE_TIME: 60,

    WALL: {
        HP: 95,
        COLOR: '#00f3ff',
        OFFLINE_COLOR: '#334155',
    },

    STRUCTURES: {
        core: {
            name: 'Noyau',
            hp: 300,
            radius: 22,
            color: '#00ff88',
            range: 215,
            fireRate: 1.35,
            damage: 15,
            energyProvide: 10,
            energyCost: 0,
            upgradeCosts: [65, 150],
            desc: 'Cœur du réseau. L’améliorer au Niv. 2 débloque les spécialisations de Tourelles.'
        },
        turret: {
            name: 'Tourelle',
            baseCost: 25,
            costScale: 1.15,
            hp: 75,
            radius: 14,
            color: '#00f3ff',
            range: 235,
            fireRate: 2.2,
            damage: 18,
            energyProvide: 0,
            energyCost: 4,
            upgradeCosts: [35, 80],
            desc: 'Défense standard polyvalente. Évolue en Rafale ou Railgun au Niv. 3.'
        },
        tesla: {
            name: 'Tourelle Tesla',
            unlockSkill: 'unlock_tesla',
            unlockText: 'Compétence Labo : Déblocage Tesla',
            baseCost: 45,
            costScale: 1.18,
            hp: 70,
            radius: 15,
            color: '#38bdf8',
            range: 205,
            fireRate: 1.2,
            damage: 15,
            chainCount: 3,
            chainRange: 120,
            energyProvide: 0,
            energyCost: 6,
            upgradeCosts: [55, 115],
            desc: 'Projette un arc électrique qui rebondit sur 3 cibles proches. Idéal contre les essaims.'
        },
        generator: {
            name: 'Générateur',
            baseCost: 40,
            costScale: 1.22,
            hp: 70,
            radius: 15,
            color: '#ffb703',
            shieldBonus: 65,
            shieldRegen: 10,
            energyProvide: 12,
            energyCost: 0,
            upgradeCosts: [50, 105],
            desc: 'Augmente la capacité énergétique globale et projette un bouclier sur ses voisins directs.'
        },
        repair: {
            name: 'Réparateur',
            unlockSkill: 'unlock_repair',
            unlockText: 'Compétence Labo : Déblocage Réparateur',
            baseCost: 35,
            costScale: 1.18,
            hp: 65,
            radius: 13,
            color: '#34d399',
            repairRate: 9,
            energyProvide: 0,
            energyCost: 3,
            upgradeCosts: [45, 95],
            desc: 'Répare en continu la structure des câbles et nœuds directement reliés à lui.'
        },
        pylon: {
            name: 'Relais',
            baseCost: 15,
            costScale: 1.1,
            hp: 115,
            radius: 10,
            color: '#c77dff',
            energyProvide: 0,
            energyCost: 0,
            upgradeCosts: [25, 55],
            desc: 'Étend le réseau à moindre coût et renforce les PV des murs qui y sont attachés.'
        }
    },

    TURRET_SPECS: {
        rafale: { name: 'Rafale', damageMult: 0.9, fireRateMult: 2.3, rangeMult: 1.1, color: '#00f3ff' },
        railgun: { name: 'Railgun', damageMult: 3.6, fireRateMult: 0.65, rangeMult: 1.5, color: '#f43f5e' }
    },

    // Arbre de compétences en partie (coût en Points Système PS)
    SKILL_TREE: [
        {
            branch: 'RÉSEAU',
            color: 'neon-cyan',
            skills: [
                { id: 'mesh', name: 'Maillage Dense', max: 2, cost: 1, desc: '+1 mur automatique généré lors de la pose d’une structure.' },
                { id: 'voltage', name: 'Câbles Haute Tension', max: 3, cost: 1, desc: 'Les murs alimentés infligent 12 dég./s par niveau aux ennemis au contact.' },
                { id: 'range', name: 'Portée Étendue', max: 2, cost: 1, desc: '+20% de distance maximale de connexion entre les nœuds.' }
            ]
        },
        {
            branch: 'ARSENAL',
            color: 'neon-blue',
            skills: [
                { id: 'unlock_tesla', name: 'Déblocage : Tesla', max: 1, cost: 1, desc: 'Déverrouille la Tourelle Tesla (arc électrique multi-cibles).' },
                { id: 'unlock_repair', name: 'Déblocage : Réparateur', max: 1, cost: 1, desc: 'Déverrouille le Module de Réparation local.' },
                { id: 'piercing', name: 'Munitions Perforantes', max: 3, cost: 1, desc: '+15% de dégâts globaux et +25% contre les blindages (Briseurs & Boss).' }
            ]
        },
        {
            branch: 'BASTION',
            color: 'neon-amber',
            skills: [
                { id: 'recycle', name: 'Recyclage Intégral', max: 2, cost: 1, desc: 'Remboursement au démantèlement : 75% (Niv. 1) puis 100% (Niv. 2).' },
                { id: 'autosolder', name: 'Auto-Soudure', max: 2, cost: 1, desc: 'Accélère fortement la régénération des murs pendant la Compilation.' },
                { id: 'capacitor', name: 'Condensateur de Flux', max: 3, cost: 1, desc: '+6 ⚡ d’énergie maximale globale par niveau.' }
            ]
        }
    ],

    ENEMIES: {
        hunter: {
            name: 'Chasseur',
            color: '#ff2a55',
            baseHp: 24,
            hpScale: 7,
            baseSpeed: 52,
            speedScale: 2.2,
            baseDamage: 14,
            damageScale: 1.8,
            reward: 6,
            radius: 9,
            armored: false,
            desc: 'Unité d’assaut standard. Fonce en ligne droite vers le Noyau.',
            weakness: 'Vulnérable à toutes les défenses. Un simple maillage de murs suffit à le ralentir.'
        },
        scout: {
            name: 'Éclaireur',
            color: '#ff9f1c',
            baseHp: 14,
            hpScale: 4,
            baseSpeed: 94,
            speedScale: 3.2,
            baseDamage: 11,
            damageScale: 1.4,
            reward: 5,
            radius: 7,
            armored: false,
            desc: 'Intercepteur rapide attaquant en essaims pour saturer les tourelles.',
            weakness: 'Tourelle Tesla (arcs en chaîne) et Tourelle spécialisée Rafale.'
        },
        breaker: {
            name: 'Briseur',
            color: '#e040fb',
            baseHp: 85,
            hpScale: 24,
            baseSpeed: 30,
            speedScale: 1.1,
            baseDamage: 26,
            damageScale: 3.2,
            reward: 18,
            radius: 13,
            armored: true,
            desc: 'Unité lourde blindée conçue pour enfoncer les lignes de murs.',
            weakness: 'Tourelle Railgun, Munitions Perforantes et murs protégés par Générateur.'
        },
        disruptor: {
            name: 'Boss Disrupteur',
            color: '#ffffff',
            baseHp: 340,
            hpScale: 95,
            baseSpeed: 22,
            speedScale: 0.6,
            baseDamage: 38,
            damageScale: 4.5,
            reward: 65,
            radius: 20,
            armored: true,
            auraRadius: 135,
            desc: 'Entité géométrique majeure (toutes les 5 vagues). Émet un champ EMP qui neutralise les boucliers autour de lui.',
            weakness: 'Focus longue portée (Railgun) avant qu’il n’atteigne vos générateurs.'
        }
    },

    PRESTIGE: [
        { id: 'dmg', name: 'Dégâts +10%', baseCost: 3, scale: 1.6 },
        { id: 'wall', name: 'PV Murs +15%', baseCost: 3, scale: 1.5 },
        { id: 'bits', name: 'Bits +10%', baseCost: 4, scale: 1.7 },
        { id: 'energy', name: 'Énergie +4 ⚡', baseCost: 4, scale: 1.8 }
    ]
};