/**
 * js/calculator.js — Pure, DOM-free calculation engine for MH Wilds hunting loop:
 * - Weapon recursive upgrade material tracing (DAG cycle-guarded) vs direct craft
 * - Charm Lv delta calculation
 * - Decoration & Artian appraisal aggregation
 * - Craftable item detection & Large Monster priority scoring + [要: 部位破壊]
 */

export function getStageOrder(data, stageId) {
  const s = (data?.meta?.stages || []).find((x) => x.id === stageId);
  return s ? s.order : 999;
}

export function isStageUnlocked(data, itemStageId, currentStageId, spoilerFilterEnabled) {
  if (!spoilerFilterEnabled) return true;
  if (!itemStageId) return true;
  return getStageOrder(data, itemStageId) <= getStageOrder(data, currentStageId);
}

/**
 * Trace weapon materials.
 * - craftMode === 'direct' && weapon.craftMaterials -> direct craft materials only, no ancestors.
 * - Otherwise walk parentId until an owned weapon or root is reached (cycle-guarded).
 */
export function resolveWeaponMaterials(weapon, data, ownedSet, craftMode = 'upgrade') {
  if (!weapon) return { materials: [], ancestors: [], mode: 'upgrade' };

  if (craftMode === 'direct' && Array.isArray(weapon.craftMaterials) && weapon.craftMaterials.length) {
    return {
      materials: weapon.craftMaterials.map((m) => ({ ...m })),
      ancestors: [],
      mode: 'direct'
    };
  }

  const acc = new Map();
  const ancestors = [];
  const visited = new Set([weapon.id]);

  const addMats = (list) => {
    for (const m of list || []) {
      acc.set(m.materialId, (acc.get(m.materialId) || 0) + m.qty);
    }
  };

  addMats(weapon.upgradeMaterials || weapon.materials || []);

  let parentId = weapon.parentId;
  while (parentId && !visited.has(parentId) && !ownedSet.has(parentId)) {
    visited.add(parentId);
    const parent = data.byId.weapons.get(parentId);
    if (!parent) break;
    ancestors.push(parent.id);
    addMats(parent.upgradeMaterials || parent.craftMaterials || []);
    parentId = parent.parentId;
  }

  return {
    materials: [...acc.entries()].map(([materialId, qty]) => ({ materialId, qty })),
    ancestors,
    mode: 'upgrade'
  };
}

export function resolveCharmMaterials(charm, ownedLv = 0, targetLv = 0) {
  if (!charm || targetLv <= ownedLv) return [];
  const acc = new Map();
  for (const lv of charm.levels || []) {
    if (lv.level > ownedLv && lv.level <= targetLv) {
      for (const m of lv.materials || []) {
        acc.set(m.materialId, (acc.get(m.materialId) || 0) + m.qty);
      }
    }
  }
  return [...acc.entries()].map(([materialId, qty]) => ({ materialId, qty }));
}

export function aggregateRequirements(data, packState, scope = 'now') {
  const ownedSet = new Set(packState?.equipment?.ownedIds || []);
  const ownedQty = packState?.materials?.ownedQty || {};
  const wishlist = packState?.equipment?.wishlist || {};
  const charmProgress = packState?.equipment?.charmProgress || {};
  const decos = packState?.equipment?.decorations || {};
  const artians = packState?.equipment?.artianItems || [];

  const matMap = new Map(); // materialId -> { materialId, needed, owned, shortage, usedBy: [] }
  const craftable = [];
  const almostReady = [];

  const registerTarget = (targetInfo, mats) => {
    let missingTypes = 0;
    let totalMissingUnits = 0;

    for (const { materialId, qty } of mats) {
      if (!data.byId.materials.has(materialId)) continue;
      if (!matMap.has(materialId)) {
        const have = Math.max(0, Number(ownedQty[materialId] || 0));
        matMap.set(materialId, { materialId, needed: 0, owned: have, shortage: 0, usedBy: [] });
      }
      const entry = matMap.get(materialId);
      entry.needed += qty;
      entry.usedBy.push({ ...targetInfo, qty });

      const have = Math.max(0, Number(ownedQty[materialId] || 0));
      if (have < qty) {
        missingTypes++;
        totalMissingUnits += (qty - have);
      }
    }

    if (mats.length > 0 && missingTypes === 0) {
      craftable.push({ ...targetInfo, mats });
    } else if (missingTypes === 1 && totalMissingUnits <= 2) {
      almostReady.push({ ...targetInfo, missingUnits: totalMissingUnits, mats });
    }
  };

  // 1. Weapons & Armors in wishlist
  for (const [id, entry] of Object.entries(wishlist)) {
    if (ownedSet.has(id)) continue;
    const priority = entry?.priority || 'now';
    if (scope === 'now' && priority !== 'now') continue;

    const wpn = data.byId.weapons.get(id);
    if (wpn) {
      const res = resolveWeaponMaterials(wpn, data, ownedSet, entry?.craftMode || 'upgrade');
      registerTarget(
        {
          id: wpn.id,
          kind: 'weapon',
          name: wpn.name,
          craftMode: res.mode,
          hasDirectOption: Boolean(wpn.craftMaterials?.length && wpn.parentId),
          ancestors: res.ancestors,
          priority
        },
        res.materials
      );
      continue;
    }

    const arm = data.byId.armors.get(id);
    if (arm) {
      registerTarget(
        { id: arm.id, kind: 'armor', name: arm.name, priority, ancestors: [] },
        arm.materials || []
      );
    }
  }

  // 2. Charms with targetLv > ownedLv
  for (const [charmId, cp] of Object.entries(charmProgress)) {
    const ownedLv = Number(cp?.ownedLv || 0);
    const targetLv = Number(cp?.targetLv || 0);
    const priority = cp?.priority || 'now';
    if (targetLv <= ownedLv) continue;
    if (scope === 'now' && priority !== 'now') continue;

    const charm = data.byId.charms.get(charmId);
    if (!charm) continue;
    const mats = resolveCharmMaterials(charm, ownedLv, targetLv);
    registerTarget(
      { id: charm.id, kind: 'charm', name: `${charm.name} Lv${targetLv}`, ownedLv, targetLv, priority, ancestors: [] },
      mats
    );
  }

  // Finalize shortages & sort (shortage desc, rarity desc)
  const materials = [...matMap.values()].map((m) => ({
    ...m,
    shortage: Math.max(0, m.needed - m.owned),
    master: data.byId.materials.get(m.materialId)
  })).sort((a, b) => {
    if ((a.shortage === 0) !== (b.shortage === 0)) return a.shortage === 0 ? 1 : -1;
    if (b.shortage !== a.shortage) return b.shortage - a.shortage;
    return (b.master?.rarity || 0) - (a.master?.rarity || 0);
  });

  // 3. Appraisal / Melding (Decorations with owned < target)
  const appraisals = [];
  for (const [decoId, dState] of Object.entries(decos)) {
    const owned = Number(dState?.owned || 0);
    const target = Number(dState?.target || 0);
    if (target <= owned) continue;
    const deco = data.byId.decorations.get(decoId);
    if (!deco) continue;
    appraisals.push({
      id: deco.id,
      name: deco.name,
      decoType: deco.decoType,
      sourceType: deco.sourceType,
      sourceLabel: deco.sourceLabel,
      owned,
      target,
      shortage: target - owned
    });
  }

  // 4. Artian targets
  const artianTargets = artians.filter((a) => a.status === 'target');

  const totalShortage = materials.reduce((s, m) => s + (m.shortage > 0 ? 1 : 0), 0)
    + appraisals.length
    + artianTargets.length;

  return {
    craftable,
    almostReady,
    materials,
    appraisals,
    artianTargets,
    totalShortage,
    craftableCount: craftable.length
  };
}

export function recommendLargeMonsters(data, reqs) {
  const scoreMap = new Map(); // monsterId -> { monster, score, materials: [], parts: Set }
  const gatheringNeeds = [];

  for (const m of reqs.materials) {
    if (m.shortage <= 0 || !m.master) continue;
    const sources = m.master.sources || [];
    let matchedMonster = false;

    for (const src of sources) {
      if (!src.monsterId) continue;
      const mon = data.byId.monsters.get(src.monsterId);
      if (!mon) continue;
      matchedMonster = true;
      if (!scoreMap.has(mon.id)) {
        scoreMap.set(mon.id, { monster: mon, score: 0, materials: [], parts: new Set() });
      }
      const rec = scoreMap.get(mon.id);
      const weight = (m.usedBy.length || 1) * (m.master.rarity || 5) + m.shortage;
      rec.score += weight;
      if (!rec.materials.some((x) => x.materialId === m.materialId)) {
        rec.materials.push(m);
      }
      if (src.part) rec.parts.add(src.part);
    }

    if (!matchedMonster) {
      gatheringNeeds.push(m);
    }
  }

  const monsters = [...scoreMap.values()]
    .map((r) => ({ ...r, parts: [...r.parts] }))
    .sort((a, b) => b.score - a.score);

  return { monsters, gatheringNeeds };
}

export function getMonsterNeededInfo(monsterId, data, reqs) {
  const mats = [];
  const parts = new Set();
  for (const m of reqs.materials) {
    if (m.shortage <= 0 || !m.master) continue;
    for (const src of m.master.sources || []) {
      if (src.monsterId === monsterId) {
        mats.push({ ...m, source: src });
        if (src.part) parts.add(src.part);
      }
    }
  }
  return { materials: mats, parts: [...parts] };
}

export function computeCollectionStats(data, packState) {
  const ownedSet = new Set(packState?.equipment?.ownedIds || []);
  const wpnTotal = data.weapons.length;
  const wpnOwned = data.weapons.filter((w) => ownedSet.has(w.id)).length;
  const armTotal = data.armors.length;
  const armOwned = data.armors.filter((a) => ownedSet.has(a.id)).length;
  const charmTotal = data.charms.length;
  const charmOwned = data.charms.filter((c) => (packState?.equipment?.charmProgress?.[c.id]?.ownedLv || 0) > 0).length;

  const allProgressItems = (data.progress?.phases || []).flatMap((p) => p.items || []);
  const completedSet = new Set(packState?.progress?.completedIds || []);
  const progTotal = allProgressItems.length;
  const progDone = allProgressItems.filter((i) => completedSet.has(i.id)).length;

  const eqTotal = wpnTotal + armTotal + charmTotal;
  const eqOwned = wpnOwned + armOwned + charmOwned;

  return {
    eqOwned,
    eqTotal,
    eqPct: eqTotal ? Math.round((eqOwned / eqTotal) * 100) : 0,
    wpnOwned,
    wpnTotal,
    armOwned,
    armTotal,
    charmOwned,
    charmTotal,
    progDone,
    progTotal,
    progPct: progTotal ? Math.round((progDone / progTotal) * 100) : 0
  };
}
