/**
 * js/store.js — Namespaced localStorage store (mhwilds_sw2_guide::*),
 * schema migration, memory fallback, 2-action Undo & Deterministic Smart Merge.
 */

export const SCHEMA_VERSION = 3;
export const KEY_PREFIX = 'mhwilds_sw2_guide::';
export const KEY_STATE = `${KEY_PREFIX}state`;
export const KEY_THEME = `${KEY_PREFIX}theme`;

export function createDefaultPackState() {
  return {
    profile: {
      hunterName: '',
      hr: 1,
      currentStage: 'ch1',
      hunterBodyType: 'female', // 'female' | 'male'
      favoriteWeapons: ['great_sword', 'bow'],
      primaryWeapon: 'great_sword',
      secondaryWeapon: 'bow',
      onboardingDone: true
    },
    progress: {
      completedIds: [],
      discoveredCampIds: [],
      activeCampIds: [],
      customTasks: []
    },
    equipment: {
      ownedIds: [],
      ownedDesignTypes: {}, // { [armorId]: { type1: bool, type2: bool } }
      wishlist: {},         // { [id]: { priority: 'now'|'later', craftMode?: 'upgrade'|'direct' } }
      charmProgress: {},    // { [charmId]: { ownedLv, targetLv, priority: 'now'|'later' } }
      decorations: {},      // { [decoId]: { owned, target } }
      artianItems: []
    },
    materials: { ownedQty: {} },
    monsterNotes: {},       // { [monId]: { huntedCount, smallCrown, largeCrown, memo } }
    layered: {
      favoriteIds: [],      // favorited outfit IDs
      wornIds: [],          // crafted/worn outfit IDs
      imageOverrides: {}    // { [outfitId]: { imageUrl, sourceName?, sourceUrl? } }
    },
    favoriteMeals: [],
    customMeals: [],
    customData: {
      weapons: [],
      armors: [],
      charms: [],
      decorations: [],
      monsters: [],
      materials: [],
      quests: [],
      layered: [],
      progress: [],
      tips: []
    }
  };
}

export function createDefaultState() {
  const prefersLight = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-color-scheme: light)').matches;
  return {
    schemaVersion: SCHEMA_VERSION,
    basePackId: 'mhwilds-switch2',
    enabledAddons: ['my-custom'],
    settings: {
      theme: prefersLight ? 'light' : 'dark',
      spoilerFilterEnabled: true,
      trackArmorDesignTypes: true
    },
    packs: {
      'mhwilds-switch2': createDefaultPackState()
    }
  };
}

function migrateState(saved) {
  if (!saved || typeof saved !== 'object') return createDefaultState();
  const ver = Number(saved.schemaVersion || 1);
  if (ver > SCHEMA_VERSION) {
    throw new Error(`新しいバージョン(v${ver})のデータです。サイトを再読み込みして最新版にしてください。`);
  }
  const next = structuredClone(saved);
  if (ver < 3) {
    next.basePackId = next.basePackId || next.activePackId || 'mhwilds-switch2';
    delete next.activePackId;
    next.enabledAddons = Array.isArray(next.enabledAddons) ? next.enabledAddons : ['my-custom'];
    next.schemaVersion = SCHEMA_VERSION;
  }
  const def = createDefaultState();
  next.settings = { ...def.settings, ...(next.settings || {}) };
  next.packs = next.packs || {};
  if (!next.packs[next.basePackId]) {
    next.packs[next.basePackId] = createDefaultPackState();
  } else {
    const pDef = createDefaultPackState();
    const p = next.packs[next.basePackId];
    const savedProf = p.profile || {};
    p.profile = { ...pDef.profile, ...savedProf };
    if (!Array.isArray(savedProf.favoriteWeapons)) {
      p.profile.favoriteWeapons = [...new Set([savedProf.primaryWeapon || 'great_sword', savedProf.secondaryWeapon].filter(Boolean))];
    } else {
      p.profile.favoriteWeapons = [...new Set(savedProf.favoriteWeapons.filter(Boolean))];
    }
    if (p.profile.favoriteWeapons.length) {
      p.profile.primaryWeapon = p.profile.favoriteWeapons[0];
    }
    p.progress = { ...pDef.progress, ...(p.progress || {}) };
    p.equipment = { ...pDef.equipment, ...(p.equipment || {}) };
    p.materials = { ...pDef.materials, ...(p.materials || {}) };
    p.monsterNotes = p.monsterNotes || {};
    p.layered = { ...pDef.layered, ...(p.layered || {}) };
    p.layered.favoriteIds = Array.isArray(p.layered.favoriteIds) ? p.layered.favoriteIds : [];
    p.layered.wornIds = Array.isArray(p.layered.wornIds) ? p.layered.wornIds : [];
    p.layered.imageOverrides = p.layered.imageOverrides && typeof p.layered.imageOverrides === 'object' ? p.layered.imageOverrides : {};
    p.favoriteMeals = Array.isArray(p.favoriteMeals) ? p.favoriteMeals : [];
    p.customMeals = Array.isArray(p.customMeals) ? p.customMeals : [];
    p.customData = { ...pDef.customData, ...(p.customData || {}) };
    p.customData.layered = Array.isArray(p.customData.layered) ? p.customData.layered : [];
  }
  return next;
}

/** Deterministic non-destructive Smart Merge (no interactive conflict dialog) */
export function smartMergeStates(current, incoming) {
  const inc = migrateState(incoming);
  const out = structuredClone(current);
  out.enabledAddons = [...new Set([...(out.enabledAddons || []), ...(inc.enabledAddons || [])])];

  for (const [packId, incPack] of Object.entries(inc.packs || {})) {
    if (!out.packs[packId]) {
      out.packs[packId] = structuredClone(incPack);
      continue;
    }
    const cur = out.packs[packId];
    cur.profile.hr = Math.max(Number(cur.profile.hr || 1), Number(incPack.profile?.hr || 1));
    if (incPack.profile?.hunterName && !cur.profile.hunterName) cur.profile.hunterName = incPack.profile.hunterName;
    cur.profile.favoriteWeapons = [...new Set([...(cur.profile.favoriteWeapons || []), ...(incPack.profile?.favoriteWeapons || [])])];

    // Progress sets: union
    cur.progress.completedIds = [...new Set([...cur.progress.completedIds, ...(incPack.progress?.completedIds || [])])];
    cur.progress.discoveredCampIds = [...new Set([...cur.progress.discoveredCampIds, ...(incPack.progress?.discoveredCampIds || [])])];
    cur.progress.activeCampIds = [...new Set([...cur.progress.activeCampIds, ...(incPack.progress?.activeCampIds || [])])];
    const taskIds = new Set(cur.progress.customTasks.map((t) => t.id));
    for (const t of incPack.progress?.customTasks || []) {
      if (!taskIds.has(t.id)) cur.progress.customTasks.push(structuredClone(t));
    }

    // Equipment: union of owned & wishlist, max levels/counts
    cur.equipment.ownedIds = [...new Set([...cur.equipment.ownedIds, ...(incPack.equipment?.ownedIds || [])])];
    for (const [id, dt] of Object.entries(incPack.equipment?.ownedDesignTypes || {})) {
      const prev = cur.equipment.ownedDesignTypes[id] || { type1: false, type2: false };
      cur.equipment.ownedDesignTypes[id] = { type1: prev.type1 || !!dt.type1, type2: prev.type2 || !!dt.type2 };
    }
    for (const [id, wl] of Object.entries(incPack.equipment?.wishlist || {})) {
      if (!cur.equipment.ownedIds.includes(id)) {
        cur.equipment.wishlist[id] = cur.equipment.wishlist[id] || structuredClone(wl);
      }
    }
    for (const [id, cp] of Object.entries(incPack.equipment?.charmProgress || {})) {
      const prev = cur.equipment.charmProgress[id] || { ownedLv: 0, targetLv: 0, priority: 'now' };
      cur.equipment.charmProgress[id] = {
        ownedLv: Math.max(prev.ownedLv || 0, cp.ownedLv || 0),
        targetLv: Math.max(prev.targetLv || 0, cp.targetLv || 0),
        priority: prev.priority === 'now' || cp.priority === 'now' ? 'now' : 'later'
      };
    }
    for (const [id, d] of Object.entries(incPack.equipment?.decorations || {})) {
      const prev = cur.equipment.decorations[id] || { owned: 0, target: 0 };
      cur.equipment.decorations[id] = {
        owned: Math.max(prev.owned || 0, d.owned || 0),
        target: Math.max(prev.target || 0, d.target || 0)
      };
    }
    const artIds = new Set(cur.equipment.artianItems.map((a) => a.id));
    for (const a of incPack.equipment?.artianItems || []) {
      if (!artIds.has(a.id)) cur.equipment.artianItems.push(structuredClone(a));
    }

    // Materials: max
    for (const [id, qty] of Object.entries(incPack.materials?.ownedQty || {})) {
      cur.materials.ownedQty[id] = Math.max(Number(cur.materials.ownedQty[id] || 0), Number(qty || 0));
    }

    // Monster notes: max counts, OR crowns, separator-joined memos if different
    for (const [id, mn] of Object.entries(incPack.monsterNotes || {})) {
      const prev = cur.monsterNotes[id] || { huntedCount: 0, smallCrown: false, largeCrown: false, memo: '' };
      let memo = prev.memo || '';
      const incMemo = (mn.memo || '').trim();
      if (incMemo && incMemo !== memo.trim()) {
        memo = memo.trim() ? `${memo.trim()}\n---\n${incMemo}` : incMemo;
      }
      cur.monsterNotes[id] = {
        huntedCount: Math.max(Number(prev.huntedCount || 0), Number(mn.huntedCount || 0)),
        smallCrown: !!prev.smallCrown || !!mn.smallCrown,
        largeCrown: !!prev.largeCrown || !!mn.largeCrown,
        memo
      };
    }

    // Layered outfits: union favorites, worn, overrides & custom outfits
    cur.layered = cur.layered || { favoriteIds: [], wornIds: [], imageOverrides: {} };
    cur.layered.favoriteIds = [...new Set([...(cur.layered.favoriteIds || []), ...(incPack.layered?.favoriteIds || [])])];
    cur.layered.wornIds = [...new Set([...(cur.layered.wornIds || []), ...(incPack.layered?.wornIds || [])])];
    cur.layered.imageOverrides = { ...(incPack.layered?.imageOverrides || {}), ...(cur.layered.imageOverrides || {}) };
    cur.customData.layered = Array.isArray(cur.customData.layered) ? cur.customData.layered : [];
    const customLayIds = new Set(cur.customData.layered.map((x) => x.id));
    for (const item of incPack.customData?.layered || []) {
      if (item?.id && !customLayIds.has(item.id)) {
        cur.customData.layered.push(structuredClone(item));
        customLayIds.add(item.id);
      }
    }

    cur.favoriteMeals = [...new Set([...cur.favoriteMeals, ...(incPack.favoriteMeals || [])])];
  }
  return out;
}

export class Store {
  constructor() {
    this.storageFailed = false;
    this.listeners = new Set();
    this.lastUndo = null;
    this.syncProvider = null; // Phase 3 SyncProvider hook (e.g. GitHub Gist)
    this.state = this._load();
    this.applyTheme();
  }

  _load() {
    try {
      const raw = localStorage.getItem(KEY_STATE);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      if (Number(parsed?.schemaVersion || 1) < SCHEMA_VERSION) {
        try { localStorage.setItem(`${KEY_PREFIX}backup_v${parsed.schemaVersion || 1}`, raw); } catch {}
      }
      return migrateState(parsed);
    } catch {
      this.storageFailed = true;
      return createDefaultState();
    }
  }

  _save() {
    try {
      localStorage.setItem(KEY_STATE, JSON.stringify(this.state));
      localStorage.setItem(KEY_THEME, this.state.settings.theme);
      this.storageFailed = false;
    } catch {
      this.storageFailed = true;
    }
  }

  get pack() {
    if (!this.state.packs[this.state.basePackId]) {
      this.state.packs[this.state.basePackId] = createDefaultPackState();
    }
    return this.state.packs[this.state.basePackId];
  }

  applyTheme() {
    if (typeof document === 'undefined') return;
    const t = this.state.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === 'light' ? '#F4F1EA' : '#131314';
  }

  subscribe(fn, signal) {
    this.listeners.add(fn);
    if (signal) {
      signal.addEventListener('abort', () => this.listeners.delete(fn), { once: true });
    }
    return () => this.listeners.delete(fn);
  }

  emit() {
    this._save();
    for (const fn of this.listeners) fn(this.state);
  }

  mutate(fn, { undoLabel = null, altUndo = null } = {}) {
    const prevSnapshot = undoLabel ? structuredClone(this.state) : null;
    fn(this.state, this.pack);
    this.applyTheme();
    this.emit();
    if (undoLabel && prevSnapshot) {
      this.lastUndo = { label: undoLabel, prevSnapshot, altUndo };
      return this.lastUndo;
    }
    return null;
  }

  restoreSnapshot(snapshot) {
    if (!snapshot) return;
    this.state = structuredClone(snapshot);
    this.applyTheme();
    this.emit();
  }

  undoLast() {
    if (!this.lastUndo?.prevSnapshot) return false;
    const snap = this.lastUndo.prevSnapshot;
    this.lastUndo = null;
    this.restoreSnapshot(snap);
    return true;
  }

  savePreImportBackup() {
    try {
      localStorage.setItem(`${KEY_PREFIX}backup_pre_import`, JSON.stringify(this.state));
    } catch {}
  }

  importState(incomingObj, mode = 'merge') {
    if (Number(incomingObj?.schemaVersion || 1) > SCHEMA_VERSION) {
      throw new Error(`上位バージョン(v${incomingObj.schemaVersion})のデータは読み込めません。サイトを更新してください。`);
    }
    this.savePreImportBackup();
    if (mode === 'replace') {
      this.state = migrateState(incomingObj);
    } else {
      this.state = smartMergeStates(this.state, incomingObj);
    }
    this.applyTheme();
    this.emit();
  }

  resetAll() {
    this.savePreImportBackup();
    this.state = createDefaultState();
    this.applyTheme();
    this.emit();
  }
}
