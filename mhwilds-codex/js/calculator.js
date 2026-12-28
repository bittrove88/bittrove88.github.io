/**
 * js/calculator.js — Pure, DOM-free calculation engine
 * - Story-stage craftable weapon auto-filter (never hides story/quests/monsters)
 * - Next weapon recommendations & inline target-monster / required-material summaries
 * - Recommended Hunting Grounds (おすすめの狩場): maps checked ★ target weapons to
 *   optimal quests (Free / Side / Tempered / Event-TU / Gathering), bosses, fields & parts to break
 */

export function getStageOrder(data, stageId) {
  const s = (data?.meta?.stages || []).find((x) => x.id === stageId);
  return s ? s.order : 999;
}

export function isStageUnlocked(data, itemStageId, currentStageId, filterEnabled = true) {
  if (!filterEnabled) return true;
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

/**
 * Resolve all obtainable material IDs for a quest (explicit rewardMaterials + rank-compatible monster drops).
 */
export function getQuestMaterialIds(quest, data) {
  const set = new Set(quest?.rewardMaterials || []);
  const monSet = new Set(quest?.monsterIds || []);
  if (monSet.size > 0 && Array.isArray(data?.materials)) {
    for (const mat of data.materials) {
      for (const src of mat.sources || []) {
        if (!src.monsterId || !monSet.has(src.monsterId)) continue;
        if (src.method === 'quest') continue; // quest-exclusive tickets stay in explicit rewardMaterials
        if (!quest.rank || !src.rank || src.rank === quest.rank) {
          set.add(mat.id);
        }
      }
    }
  }
  return set;
}

export function getQuestsForMonster(monsterId, data) {
  return (data?.quests || []).filter((q) => (q.monsterIds || []).includes(monsterId));
}

/**
 * Recommend the best Hunting Grounds (Quests & Fields) to farm a set of required materials.
 * Uses greedy set-cover ranking so top results cover ALL distinct required materials with fewest quests.
 */
export function recommendHuntingGrounds(data, requiredMaterials = [], packState = null, limit = 8) {
  const quests = data?.quests || [];
  if (!quests.length || !requiredMaterials.length) return [];

  const curStage = packState?.profile?.currentStage || 'tu4';
  const completedSet = new Set(packState?.progress?.completedIds || []);
  const reqMap = new Map();
  for (const m of requiredMaterials) {
    const id = m.materialId;
    const master = m.master || data.byId.materials.get(id);
    if (!master) continue;
    reqMap.set(id, {
      materialId: id,
      needed: m.needed ?? m.qty ?? 1,
      master,
      usedBy: m.usedBy || []
    });
  }
  if (reqMap.size === 0) return [];

  const candidates = [];
  for (const q of quests) {
    const qMatIds = getQuestMaterialIds(q, data);
    const matchedMaterials = [];
    const partsSet = new Set();
    const targetsSet = new Set();
    const matchedMonIds = new Set();
    const qMonSet = new Set(q.monsterIds || []);

    for (const [matId, req] of reqMap.entries()) {
      if (!qMatIds.has(matId)) continue;
      const src = (req.master.sources || []).find((s) => s.monsterId && qMonSet.has(s.monsterId))
        || req.master.sources?.[0];
      if (src?.monsterId && qMonSet.has(src.monsterId)) matchedMonIds.add(src.monsterId);
      if (src?.part) partsSet.add(src.part);
      for (const u of req.usedBy) {
        if (u?.name) targetsSet.add(u.name);
      }
      matchedMaterials.push({
        materialId: matId,
        name: req.master.name,
        needed: req.needed,
        rarity: req.master.rarity || 4,
        part: src?.part || null
      });
    }

    if (!matchedMaterials.length) continue;

    matchedMaterials.sort((a, b) => (b.rarity - a.rarity) || (b.needed - a.needed));

    const unlocked = isStageUnlocked(data, q.unlockStage, curStage, true);
    const completed = completedSet.has(q.id);
    const catBonus = q.category === 'tempered' ? 12 : q.category === 'free' ? 8 : q.category === 'event' ? 6 : 4;
    const matWeight = matchedMaterials.reduce((s, m) => s + m.rarity * 2 + m.needed, 0);
    const baseScore = (unlocked ? 120 : 0)
      + matchedMaterials.length * 32
      + matchedMonIds.size * 18
      + matWeight
      + catBonus
      + (completed ? 0 : 4);

    candidates.push({
      quest: q,
      fieldName: data.meta?.fields?.[q.field]?.name || q.field,
      unlocked,
      completed,
      baseScore,
      matchedMaterials,
      matchedMatIdSet: new Set(matchedMaterials.map((m) => m.materialId)),
      monsters: (q.monsterIds || []).map((id) => data.byId.monsters.get(id)).filter(Boolean),
      partsToBreak: [...partsSet],
      targetNames: [...targetsSet]
    });
  }

  // Greedy set-cover selection: prioritize covering uncovered needed materials first
  const uncovered = new Set(reqMap.keys());
  const selected = [];
  const remaining = [...candidates];

  while (remaining.length > 0 && selected.length < limit) {
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < remaining.length; i++) {
      const c = remaining[i];
      let newlyCovered = 0;
      for (const mid of c.matchedMatIdSet) {
        if (uncovered.has(mid)) newlyCovered++;
      }
      const effScore = c.baseScore + (uncovered.size > 0 ? newlyCovered * 60 : 0);
      if (effScore > bestScore) {
        bestScore = effScore;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    for (const mid of picked.matchedMatIdSet) uncovered.delete(mid);
    const { matchedMatIdSet: _, baseScore: __, ...clean } = picked;
    selected.push({ ...clean, score: bestScore });
    // Stop adding redundant lower-priority quests once all materials are covered and we have up to 4 alternatives
    if (uncovered.size === 0 && selected.length >= Math.min(limit, Math.max(3, reqMap.size))) break;
  }

  return selected;
}

/**
 * Summarize required materials, target monsters & best quests directly for any single weapon.
 */
export function getWeaponHuntSummary(weapon, data, ownedSet, craftMode = 'upgrade', packState = null) {
  const res = resolveWeaponMaterials(weapon, data, ownedSet, craftMode);
  const mats = [];
  const monMap = new Map();
  const gathering = [];

  for (const { materialId, qty } of res.materials) {
    const master = data.byId.materials.get(materialId);
    if (!master) continue;
    const src = master.sources?.[0];
    mats.push({ materialId, name: master.name, qty, needed: qty, master, rarity: master.rarity || 4, part: src?.part || null, note: src?.note || '' });

    let hasMon = false;
    for (const s of master.sources || []) {
      if (!s.monsterId) continue;
      const mon = data.byId.monsters.get(s.monsterId);
      if (!mon) continue;
      hasMon = true;
      if (!monMap.has(mon.id)) {
        monMap.set(mon.id, { id: mon.id, name: mon.name, unlockStage: mon.unlockStage, parts: new Set() });
      }
      if (s.part) monMap.get(mon.id).parts.add(s.part);
    }
    if (!hasMon) gathering.push({ name: master.name, qty, note: src?.note || '採取' });
  }

  const monsters = [...monMap.values()].map((m) => ({ ...m, parts: [...m.parts] }));
  const topQuests = recommendHuntingGrounds(data, mats, packState, 2);

  return {
    materials: mats,
    monsters,
    gathering,
    topQuests,
    ancestors: res.ancestors,
    mode: res.mode,
    hasDirectOption: Boolean(weapon.craftMaterials?.length && weapon.parentId)
  };
}

/**
 * Recommend the best next weapons to craft for the hunter's favorite weapon types,
 * automatically filtered by current story stage when stageFilterEnabled is true.
 */
export function recommendNextWeapons(data, packState, stageFilterEnabled = true, limit = 6) {
  const ownedSet = new Set(packState?.equipment?.ownedIds || []);
  const wishlist = packState?.equipment?.wishlist || {};
  const prof = packState?.profile || {};
  const favList = Array.isArray(prof.favoriteWeapons)
    ? prof.favoriteWeapons.filter(Boolean)
    : [prof.primaryWeapon || 'great_sword', prof.secondaryWeapon || 'bow'].filter(Boolean);
  const favSet = new Set(favList);
  const leadWpn = favList[0] || null;
  const curStage = prof.currentStage || 'ch1';
  const curOrder = getStageOrder(data, curStage);

  const candidates = [];
  for (const w of data.weapons) {
    if (ownedSet.has(w.id)) continue;
    if (favSet.size > 0 && !favSet.has(w.weaponType)) continue;
    if (!isStageUnlocked(data, w.unlockStage, curStage, stageFilterEnabled)) continue;

    const wOrder = getStageOrder(data, w.unlockStage);
    const isDirectUpgrade = Boolean(w.parentId && ownedSet.has(w.parentId));
    const isLead = leadWpn && w.weaponType === leadWpn;
    const isWishlisted = Boolean(wishlist[w.id]);

    let reason = isDirectUpgrade ? '所有武器からすぐ強化可' : (wOrder >= curOrder - 1 ? '現在の進行度おすすめ' : '属性・攻略用候補');
    if (w.element?.type) {
      const elJp = { fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍' }[w.element.type];
      if (!isDirectUpgrade && elJp) reason = `${elJp}属性の主力候補`;
    }

    const score = (isDirectUpgrade ? 40 : 0)
      + (isLead ? 15 : 10)
      + wOrder * 6
      + (w.rarity || 1) * 3
      - (isWishlisted ? 5 : 0);

    candidates.push({
      weapon: w,
      score,
      reason,
      isDirectUpgrade,
      isWishlisted,
      summary: getWeaponHuntSummary(w, data, ownedSet, wishlist[w.id]?.craftMode || 'upgrade', packState)
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, limit);
}

/**
 * Aggregate all requirements from wishlisted targets (NO material inventory subtraction).
 * Computes both monster-grouped breakdown AND ranked Recommended Hunting Grounds (おすすめの狩場).
 */
export function aggregateRequirements(data, packState, scope = 'all') {
  const ownedSet = new Set(packState?.equipment?.ownedIds || []);
  const wishlist = packState?.equipment?.wishlist || {};
  const charmProgress = packState?.equipment?.charmProgress || {};
  const decos = packState?.equipment?.decorations || {};
  const artians = packState?.equipment?.artianItems || [];

  const targets = [];
  const matMap = new Map();

  const registerTarget = (targetInfo, mats) => {
    targets.push({ ...targetInfo, materials: mats });
    for (const { materialId, qty } of mats) {
      const master = data.byId.materials.get(materialId);
      if (!master) continue;
      if (!matMap.has(materialId)) {
        matMap.set(materialId, { materialId, needed: 0, master, usedBy: [] });
      }
      const entry = matMap.get(materialId);
      entry.needed += qty;
      entry.usedBy.push({ ...targetInfo, qty });
    }
  };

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
          weaponType: wpn.weaponType,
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

  const materials = [...matMap.values()].sort((a, b) => {
    if ((b.master?.rarity || 0) !== (a.master?.rarity || 0)) return (b.master?.rarity || 0) - (a.master?.rarity || 0);
    return b.needed - a.needed;
  });

  // Group required materials by Target Monster
  const monMap = new Map();
  const gatheringMaterials = [];

  for (const m of materials) {
    const sources = m.master?.sources || [];
    let matchedMonster = false;

    for (const src of sources) {
      if (!src.monsterId) continue;
      const mon = data.byId.monsters.get(src.monsterId);
      if (!mon) continue;
      matchedMonster = true;
      if (!monMap.has(mon.id)) {
        monMap.set(mon.id, { monster: mon, score: 0, parts: new Set(), materials: [], targetNames: new Set() });
      }
      const rec = monMap.get(mon.id);
      rec.score += (m.usedBy.length || 1) * (m.master.rarity || 5) + m.needed;
      if (src.part) rec.parts.add(src.part);
      for (const u of m.usedBy) rec.targetNames.add(u.name);
      if (!rec.materials.some((x) => x.materialId === m.materialId)) {
        rec.materials.push({ ...m, part: src.part || null, note: src.note || '' });
      }
    }

    if (!matchedMonster) {
      gatheringMaterials.push({ ...m, note: sources[0]?.note || '採取' });
    }
  }

  const monsterHuntPlan = [...monMap.values()]
    .map((r) => ({ ...r, parts: [...r.parts], targetNames: [...r.targetNames] }))
    .sort((a, b) => b.score - a.score);

  const recommendedHuntingGrounds = recommendHuntingGrounds(data, materials, packState, 8);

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

  const artianTargets = artians.filter((a) => a.status === 'target');

  return {
    targets,
    materials,
    monsterHuntPlan,
    gatheringMaterials,
    recommendedHuntingGrounds,
    appraisals,
    artianTargets,
    totalTargets: targets.length + appraisals.length + artianTargets.length,
    totalMonstersToHunt: monsterHuntPlan.length,
    totalHuntingGrounds: recommendedHuntingGrounds.length
  };
}

export function getMonsterNeededInfo(monsterId, data, reqs) {
  const rec = (reqs.monsterHuntPlan || []).find((m) => m.monster.id === monsterId);
  if (!rec) return { materials: [], parts: [], targetNames: [] };
  return { materials: rec.materials, parts: rec.parts, targetNames: rec.targetNames };
}

export function computeCollectionStats(data, packState) {
  const ownedSet = new Set(packState?.equipment?.ownedIds || []);
  const wpnTotal = data.weapons.length;
  const wpnOwned = data.weapons.filter((w) => ownedSet.has(w.id)).length;
  const armTotal = data.armors.length;
  const armOwned = data.armors.filter((a) => ownedSet.has(a.id)).length;
  const charmTotal = data.charms.length;
  const charmOwned = data.charms.filter((c) => (packState?.equipment?.charmProgress?.[c.id]?.ownedLv || 0) > 0).length;

  const allProgressItems = [
    ...(data.progress?.phases || []).flatMap((p) => p.items || []),
    ...(data.quests || [])
  ];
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
