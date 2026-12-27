/**
 * js/dataLoader.js — Promise.all parallel loader, 3-layer patch merge,
 * idAliases resolution, orphaned ID detection & Git-graduated custom cleanup.
 */

const ENTITY_LISTS = ['weapons', 'armors', 'charms', 'decorations', 'monsters', 'materials', 'quests', 'layered'];

export function mergeEntityList(baseList = [], overlayList = []) {
  const map = new Map();
  const order = [];
  for (const item of baseList) {
    if (!item?.id) continue;
    map.set(item.id, structuredClone(item));
    order.push(item.id);
  }
  for (const entry of overlayList || []) {
    if (!entry?.id) continue;
    if (entry._hidden) {
      map.delete(entry.id);
      continue;
    }
    if (entry._patch && map.has(entry.id)) {
      const prev = map.get(entry.id);
      const patch = { ...entry };
      delete patch._patch;
      map.set(entry.id, { ...prev, ...patch });
    } else {
      const clean = { ...entry };
      delete clean._patch;
      if (!map.has(clean.id)) order.push(clean.id);
      map.set(clean.id, structuredClone(clean));
    }
  }
  return order.filter((id) => map.has(id)).map((id) => map.get(id));
}

export function mergePackLayers(baseData, addonLayers = [], customData = {}) {
  const merged = {
    meta: structuredClone(baseData.meta),
    progress: structuredClone(baseData.progress),
    tips: structuredClone(baseData.tips),
    weapons: structuredClone(baseData.weapons || []),
    armors: structuredClone(baseData.armors || []),
    charms: structuredClone(baseData.charms || []),
    decorations: structuredClone(baseData.decorations || []),
    monsters: structuredClone(baseData.monsters || []),
    materials: structuredClone(baseData.materials || []),
    quests: structuredClone(baseData.quests || []),
    layered: structuredClone(baseData.layered || []),
    gitDefinedIds: new Set()
  };

  // Layer 2: Git Addons
  for (const addon of addonLayers) {
    if (!addon) continue;
    for (const key of ENTITY_LISTS) {
      if (Array.isArray(addon[key]) && addon[key].length) {
        merged[key] = mergeEntityList(merged[key], addon[key]);
      }
    }
    if (addon.skills && typeof addon.skills === 'object') {
      Object.assign(merged.meta.skills, addon.skills);
    }
    if (addon.idAliases && typeof addon.idAliases === 'object') {
      Object.assign(merged.meta.idAliases, addon.idAliases);
    }
    if (Array.isArray(addon.progress) && addon.progress.length) {
      merged.progress.phases.push({
        id: `phase_addon_${addon.addonId || 'custom'}`,
        title: addon.title || 'カスタム進捗',
        unlockStage: 'ch1',
        items: addon.progress
      });
    }
    if (addon.tips?.meals?.length) merged.tips.meals.push(...addon.tips.meals);
    if (addon.tips?.ailments?.length) merged.tips.ailments.push(...addon.tips.ailments);
    if (addon.tips?.safeCamps?.length) merged.tips.safeCamps.push(...addon.tips.safeCamps);
  }

  // Record all IDs present in Git (Layer 1 + Layer 2) to detect Git-graduated Layer 3 items
  for (const key of ENTITY_LISTS) {
    for (const item of merged[key]) merged.gitDefinedIds.add(item.id);
  }

  // Layer 3: User Custom Overlay
  const graduatedCustomIds = [];
  if (customData && typeof customData === 'object') {
    for (const key of ENTITY_LISTS) {
      const list = customData[key];
      if (Array.isArray(list) && list.length) {
        for (const item of list) {
          if (item?.id && !item._patch && !item._hidden && merged.gitDefinedIds.has(item.id)) {
            graduatedCustomIds.push({ entity: key, id: item.id, name: item.name || item.title || item.id });
          }
        }
        merged[key] = mergeEntityList(merged[key], list);
      }
    }
  }

  // Build fast lookup maps
  const byId = {
    weapons: new Map(merged.weapons.map((x) => [x.id, x])),
    armors: new Map(merged.armors.map((x) => [x.id, x])),
    charms: new Map(merged.charms.map((x) => [x.id, x])),
    decorations: new Map(merged.decorations.map((x) => [x.id, x])),
    monsters: new Map(merged.monsters.map((x) => [x.id, x])),
    materials: new Map(merged.materials.map((x) => [x.id, x])),
    quests: new Map(merged.quests.map((x) => [x.id, x])),
    layered: new Map(merged.layered.map((x) => [x.id, x]))
  };

  // Armor series index
  const armorSeriesMap = new Map();
  for (const a of merged.armors) {
    if (!armorSeriesMap.has(a.seriesId)) {
      armorSeriesMap.set(a.seriesId, {
        seriesId: a.seriesId,
        seriesName: a.seriesName,
        variant: a.variant,
        rank: a.rank,
        rarity: a.rarity,
        unlockStage: a.unlockStage,
        seriesSkillId: a.seriesSkillId,
        groupSkillId: a.groupSkillId,
        parts: {}
      });
    }
    armorSeriesMap.get(a.seriesId).parts[a.part] = a;
  }

  return {
    ...merged,
    byId,
    armorSeries: [...armorSeriesMap.values()],
    graduatedCustomIds
  };
}

export function resolveIdAlias(id, aliases = {}) {
  let cur = id;
  const seen = new Set();
  while (aliases[cur] && !seen.has(cur)) {
    seen.add(cur);
    cur = aliases[cur];
  }
  return cur;
}

export function findOrphanedIds(data, packState) {
  const orphans = [];
  const hasEquip = (id) => data.byId.weapons.has(id) || data.byId.armors.has(id);
  for (const id of packState?.equipment?.ownedIds || []) {
    if (!hasEquip(id)) orphans.push({ bucket: 'ownedIds', id });
  }
  for (const id of Object.keys(packState?.equipment?.wishlist || {})) {
    if (!hasEquip(id)) orphans.push({ bucket: 'wishlist', id });
  }
  for (const id of Object.keys(packState?.equipment?.charmProgress || {})) {
    if (!data.byId.charms.has(id)) orphans.push({ bucket: 'charmProgress', id });
  }
  for (const id of Object.keys(packState?.equipment?.decorations || {})) {
    if (!data.byId.decorations.has(id)) orphans.push({ bucket: 'decorations', id });
  }
  return orphans;
}

async function fetchJson(relPath, version, opts = {}) {
  const url = new URL(relPath, document.baseURI);
  if (version) url.searchParams.set('v', version);
  const res = await fetch(url, opts);
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} (${relPath})`);
    err.filePath = relPath;
    throw err;
  }
  try {
    return await res.json();
  } catch (parseErr) {
    const err = new Error(`JSON構文エラー: ${parseErr.message}`);
    err.filePath = relPath;
    throw err;
  }
}

export async function loadGameData(basePackId, enabledAddons = [], customData = {}) {
  const registry = await fetchJson('./data/registry.json', '', { cache: 'no-cache' });
  const v = registry.buildVersion || 'dev';
  const packInfo = registry.basePacks.find((p) => p.id === basePackId) || registry.basePacks[0];
  const basePath = packInfo.path.replace(/\/$/, '');

  const meta = await fetchJson(`${basePath}/meta.json`, v);
  const weaponFiles = Object.values(meta.files.weaponsByType || {});
  const armorFiles = meta.files.armors || [];

  // Parallel load all base pack files (zero lazy-load bugs!)
  const [progress, quests, layered, monsters, materials, tips, charms, decorations, ...rest] = await Promise.all([
    fetchJson(`${basePath}/${meta.files.progress}`, v),
    meta.files.quests ? fetchJson(`${basePath}/${meta.files.quests}`, v) : Promise.resolve([]),
    meta.files.layered ? fetchJson(`${basePath}/${meta.files.layered}`, v) : Promise.resolve([]),
    fetchJson(`${basePath}/${meta.files.monsters}`, v),
    fetchJson(`${basePath}/${meta.files.materials}`, v),
    fetchJson(`${basePath}/${meta.files.tips}`, v),
    fetchJson(`${basePath}/${meta.files.charms}`, v),
    fetchJson(`${basePath}/${meta.files.decorations}`, v),
    ...armorFiles.map((f) => fetchJson(`${basePath}/${f}`, v)),
    ...weaponFiles.map((f) => fetchJson(`${basePath}/${f}`, v))
  ]);

  const armors = rest.slice(0, armorFiles.length).flat();
  const weapons = rest.slice(armorFiles.length).flat();

  // Load enabled addons targeting this basePackId
  const activeAddonDefs = (registry.addons || []).filter(
    (a) => a.targetBasePackId === packInfo.id && enabledAddons.includes(a.id)
  );
  const addonLayers = await Promise.all(
    activeAddonDefs.map(async (a) => {
      if (a.format === 'directory') {
        return fetchJson(`${a.path.replace(/\/$/, '')}/addon.json`, v);
      }
      return fetchJson(a.path, v);
    })
  );

  const merged = mergePackLayers(
    { meta, progress, quests, layered, monsters, materials, tips, weapons, armors, charms, decorations },
    addonLayers,
    customData
  );

  return { registry, packInfo, ...merged };
}
