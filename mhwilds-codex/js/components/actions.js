/**
 * js/components/actions.js — Clean MH Wilds Equipment State Transitions
 * Zero material-inventory friction: marking a target as owned cleanly moves it
 * to Owned (+ auto-owns weapon ancestors when upgrading) with 1-tap Undo.
 */

import { resolveWeaponMaterials } from '../calculator.js';

export function markEquipmentOwned(ctx, id, { kind = null, targetLv = null } = {}) {
  const { store, data, toast } = ctx;
  const pack = store.pack;
  const prevState = structuredClone(store.state);

  if (kind === 'charm' || data.byId.charms.has(id)) {
    const charm = data.byId.charms.get(id);
    if (!charm) return;
    const cp = pack.equipment.charmProgress[id] || { ownedLv: 0, targetLv: 0, priority: 'now' };
    const nextLv = targetLv || Math.max(cp.targetLv || 1, (cp.ownedLv || 0) + 1);

    store.mutate((_, p) => {
      p.equipment.charmProgress[id] = {
        ownedLv: nextLv,
        targetLv: Math.max(nextLv, cp.targetLv || 0) === nextLv ? 0 : cp.targetLv,
        priority: cp.priority || 'now'
      };
    });

    toast.showUndo(`${charm.name} Lv${nextLv} を所有済にしました`, {
      onUndo: () => store.restoreSnapshot(prevState)
    });
    return;
  }

  const wpn = data.byId.weapons.get(id);
  const arm = data.byId.armors.get(id);
  const item = wpn || arm;
  if (!item) return;

  const wlEntry = pack.equipment.wishlist[id];
  const ownedSet = new Set(pack.equipment.ownedIds);
  let ancestorsAdded = [];

  if (wpn && wlEntry?.craftMode !== 'direct') {
    const res = resolveWeaponMaterials(wpn, data, ownedSet, 'upgrade');
    ancestorsAdded = res.ancestors;
  }

  store.mutate((_, p) => {
    const set = new Set(p.equipment.ownedIds);
    set.add(id);
    for (const ancId of ancestorsAdded) set.add(ancId);
    p.equipment.ownedIds = [...set];
    delete p.equipment.wishlist[id];

    if (arm && arm.rank !== 'low') {
      const prevDt = p.equipment.ownedDesignTypes[id] || { type1: false, type2: false };
      if (!prevDt.type1 && !prevDt.type2) {
        p.equipment.ownedDesignTypes[id] = { type1: true, type2: false };
      }
    }
  });

  const ancTxt = ancestorsAdded.length ? `（先祖${ancestorsAdded.length}本含む）` : '';
  toast.showUndo(`${item.name} を所有済にしました${ancTxt}`, {
    onUndo: () => store.restoreSnapshot(prevState)
  });
}

export function toggleOwnedItem(ctx, id, { designType = null } = {}) {
  const { store, data, toast } = ctx;
  const pack = store.pack;
  const arm = data.byId.armors.get(id);
  const ownedSet = new Set(pack.equipment.ownedIds);

  // Layered Armor T1/T2 mode (High Rank armor only, ownedIds stays Source of Truth)
  if (designType && arm && arm.rank !== 'low' && store.state.settings.trackArmorDesignTypes) {
    const prevState = structuredClone(store.state);
    const curDt = pack.equipment.ownedDesignTypes[id]
      || (ownedSet.has(id) ? { type1: true, type2: false } : { type1: false, type2: false });
    const nextDt = { ...curDt, [designType]: !curDt[designType] };
    const anyOwned = nextDt.type1 || nextDt.type2;

    store.mutate((_, p) => {
      p.equipment.ownedDesignTypes[id] = nextDt;
      const set = new Set(p.equipment.ownedIds);
      if (anyOwned) {
        set.add(id);
        delete p.equipment.wishlist[id];
      } else {
        set.delete(id);
      }
      p.equipment.ownedIds = [...set];
    });
    if (!anyOwned) {
      toast.showUndo(`${arm.name} の所有を解除しました`, {
        onUndo: () => store.restoreSnapshot(prevState)
      });
    }
    return;
  }

  if (ownedSet.has(id)) {
    const prevState = structuredClone(store.state);
    const item = data.byId.weapons.get(id) || arm;
    store.mutate((_, p) => {
      p.equipment.ownedIds = p.equipment.ownedIds.filter((x) => x !== id);
      delete p.equipment.ownedDesignTypes[id];
    });
    toast.showUndo(`${item?.name || id} の所有を解除しました`, {
      onUndo: () => store.restoreSnapshot(prevState)
    });
  } else {
    markEquipmentOwned(ctx, id);
  }
}

export function cycleWishlistItem(ctx, id, { mode = 'toggleTarget' } = {}) {
  const { store } = ctx;
  const pack = store.pack;
  const isOwned = pack.equipment.ownedIds.includes(id);
  const cur = pack.equipment.wishlist[id]?.priority || null;
  let next = null;
  if (mode === 'setTarget') {
    next = 'now';
  } else if (mode === 'clear') {
    next = null;
  } else {
    // Strictly 3 states: if currently target -> unowned; otherwise -> target (and remove owned)
    next = cur ? null : 'now';
  }
  store.mutate((_, p) => {
    if (!next) {
      delete p.equipment.wishlist[id];
    } else {
      if (isOwned) {
        p.equipment.ownedIds = p.equipment.ownedIds.filter((x) => x !== id);
        delete p.equipment.ownedDesignTypes[id];
      }
      const prev = p.equipment.wishlist[id] || {};
      p.equipment.wishlist[id] = { ...prev, priority: 'now' };
    }
  });
}

export function setWeaponCraftMode(ctx, weaponId, craftMode) {
  ctx.store.mutate((_, p) => {
    const cur = p.equipment.wishlist[weaponId];
    if (cur) cur.craftMode = craftMode;
  });
}
