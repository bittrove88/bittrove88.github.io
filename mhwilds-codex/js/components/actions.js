/**
 * js/components/actions.js — Unified MH Wilds Hunting-Loop State Transitions
 * Guarantees atomic material consumption, ancestor weapon auto-own,
 * ownedIds Source-of-Truth invariant for Layered T1/T2, and 2-action Undo.
 */

import { resolveWeaponMaterials, resolveCharmMaterials } from '../calculator.js';

export function consumeAndOwnEquipment(ctx, id, { kind = null, targetLv = null, consumeMaterials = true } = {}) {
  const { store, data, toast } = ctx;
  const pack = store.pack;
  const prevState = structuredClone(store.state);

  if (kind === 'charm' || data.byId.charms.has(id)) {
    const charm = data.byId.charms.get(id);
    if (!charm) return;
    const cp = pack.equipment.charmProgress[id] || { ownedLv: 0, targetLv: 0, priority: 'now' };
    const nextLv = targetLv || Math.max(cp.targetLv || 1, (cp.ownedLv || 0) + 1);
    const mats = consumeMaterials ? resolveCharmMaterials(charm, cp.ownedLv || 0, nextLv) : [];

    store.mutate((_, p) => {
      p.equipment.charmProgress[id] = {
        ownedLv: nextLv,
        targetLv: Math.max(nextLv, cp.targetLv || 0) === nextLv ? 0 : cp.targetLv,
        priority: cp.priority || 'now'
      };
      for (const m of mats) {
        const cur = Number(p.materials.ownedQty[m.materialId] || 0);
        p.materials.ownedQty[m.materialId] = Math.max(0, cur - m.qty);
      }
    });

    toast.showUndo(`${charm.name} Lv${nextLv} を所有済（素材消費）`, {
      onUndo: () => store.restoreSnapshot(prevState),
      altLabel: mats.length ? '消費しない' : null,
      onAlt: mats.length ? () => {
        store.restoreSnapshot(prevState);
        consumeAndOwnEquipment(ctx, id, { kind: 'charm', targetLv: nextLv, consumeMaterials: false });
      } : null
    });
    return;
  }

  const wpn = data.byId.weapons.get(id);
  const arm = data.byId.armors.get(id);
  const item = wpn || arm;
  if (!item) return;

  const wlEntry = pack.equipment.wishlist[id];
  const wasWishlist = Boolean(wlEntry);
  const ownedSet = new Set(pack.equipment.ownedIds);
  let matsToConsume = [];
  let ancestorsAdded = [];

  if (wasWishlist && consumeMaterials) {
    if (wpn) {
      const res = resolveWeaponMaterials(wpn, data, ownedSet, wlEntry.craftMode || 'upgrade');
      matsToConsume = res.materials;
      ancestorsAdded = res.ancestors;
    } else if (arm) {
      matsToConsume = arm.materials || [];
    }
  } else if (wpn && wlEntry?.craftMode !== 'direct') {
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

    for (const m of matsToConsume) {
      const cur = Number(p.materials.ownedQty[m.materialId] || 0);
      p.materials.ownedQty[m.materialId] = Math.max(0, cur - m.qty);
    }
  });

  const ancTxt = ancestorsAdded.length ? `先祖${ancestorsAdded.length}本含む・` : '';
  const msg = matsToConsume.length
    ? `${item.name} を所有済（${ancTxt}素材消費）`
    : `${item.name} を所有済にしました`;

  toast.showUndo(msg, {
    onUndo: () => store.restoreSnapshot(prevState),
    altLabel: matsToConsume.length ? '消費しない' : null,
    onAlt: matsToConsume.length ? () => {
      store.restoreSnapshot(prevState);
      consumeAndOwnEquipment(ctx, id, { consumeMaterials: false });
    } : null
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

    if (anyOwned && !ownedSet.has(id) && pack.equipment.wishlist[id]) {
      // Transitioning from wishlist -> owned: trigger hunting loop!
      store.mutate((_, p) => { p.equipment.ownedDesignTypes[id] = nextDt; });
      consumeAndOwnEquipment(ctx, id);
      return;
    }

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
    consumeAndOwnEquipment(ctx, id);
  }
}

export function cycleWishlistItem(ctx, id, { mode = 'toggleNow' } = {}) {
  const { store } = ctx;
  const cur = store.pack.equipment.wishlist[id]?.priority || null;
  let next = null;
  if (mode === 'cycle3') {
    next = !cur ? 'now' : cur === 'now' ? 'later' : null;
  } else if (mode === 'setLater') {
    next = cur === 'later' ? null : 'later';
  } else if (mode === 'setNow') {
    next = cur === 'now' ? null : 'now';
  } else {
    next = cur === 'now' ? null : 'now';
  }
  store.mutate((_, p) => {
    if (!next) {
      delete p.equipment.wishlist[id];
    } else {
      const prev = p.equipment.wishlist[id] || {};
      p.equipment.wishlist[id] = { ...prev, priority: next };
    }
  });
}

export function adjustMaterialQty(ctx, materialId, delta) {
  ctx.store.mutate((_, p) => {
    const cur = Number(p.materials.ownedQty[materialId] || 0);
    p.materials.ownedQty[materialId] = Math.max(0, cur + delta);
  });
}

export function setWeaponCraftMode(ctx, weaponId, craftMode) {
  ctx.store.mutate((_, p) => {
    const cur = p.equipment.wishlist[weaponId];
    if (cur) cur.craftMode = craftMode;
  });
}
