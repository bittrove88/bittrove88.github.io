import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePackLayers, resolveIdAlias, findOrphanedIds } from '../js/dataLoader.js';
import { createDefaultState, smartMergeStates } from '../js/store.js';

test('mergePackLayers applies _patch shallowly, _hidden cleanly, and flags Git-graduated Layer 3 IDs', () => {
  const base = {
    meta: { skills: {}, idAliases: { old_w1: 'w1' } },
    progress: { phases: [], camps: [] },
    tips: { meals: [], ailments: [], safeCamps: [] },
    weapons: [
      { id: 'w1', name: '鉄大剣', attack: 100, rarity: 1 },
      { id: 'w2', name: '非表示テスト', attack: 120, rarity: 2 }
    ],
    armors: [],
    charms: [],
    decorations: [],
    monsters: [],
    materials: []
  };
  const addon = {
    addonId: 'my-custom',
    weapons: [
      { id: 'w1', _patch: true, attack: 150 },
      { id: 'custom_graduated', name: 'Git還元済大剣', attack: 240, rarity: 8 }
    ]
  };
  const userCustom = {
    weapons: [
      { id: 'w2', _hidden: true },
      { id: 'custom_graduated', name: '古いローカル版', attack: 200, rarity: 8 },
      { id: 'custom_local_only', name: 'ローカル独自', attack: 210, rarity: 8 }
    ]
  };

  const merged = mergePackLayers(base, [addon], userCustom);
  assert.equal(merged.byId.weapons.get('w1').attack, 150);
  assert.equal(merged.byId.weapons.get('w1').name, '鉄大剣'); // shallow patch preserved name
  assert.equal(merged.byId.weapons.has('w2'), false); // hidden
  assert.equal(merged.byId.weapons.has('custom_local_only'), true);
  assert.equal(merged.graduatedCustomIds.length, 1);
  assert.equal(merged.graduatedCustomIds[0].id, 'custom_graduated');

  assert.equal(resolveIdAlias('old_w1', merged.meta.idAliases), 'w1');
});

test('findOrphanedIds detects unresolved IDs without deleting them', () => {
  const merged = mergePackLayers({
    meta: { skills: {}, idAliases: {} },
    progress: { phases: [], camps: [] },
    tips: { meals: [], ailments: [], safeCamps: [] },
    weapons: [{ id: 'w1', name: 'A' }],
    armors: [], charms: [], decorations: [], monsters: [], materials: []
  }, [], {});

  const orphans = findOrphanedIds(merged, {
    equipment: {
      ownedIds: ['w1', 'missing_wpn'],
      wishlist: { missing_arm: { priority: 'now' } },
      charmProgress: {},
      decorations: {}
    }
  });
  assert.equal(orphans.length, 2);
});

test('smartMergeStates performs deterministic non-destructive union/max/note-join', () => {
  const a = createDefaultState();
  const b = createDefaultState();
  const pa = a.packs['mhwilds-switch2'];
  const pb = b.packs['mhwilds-switch2'];

  pa.equipment.ownedIds = ['w1'];
  pb.equipment.ownedIds = ['w2'];
  pa.materials.ownedQty = { m1: 3 };
  pb.materials.ownedQty = { m1: 5, m2: 2 };
  pa.monsterNotes = { mon1: { huntedCount: 4, smallCrown: true, largeCrown: false, memo: 'スマホメモ' } };
  pb.monsterNotes = { mon1: { huntedCount: 7, smallCrown: false, largeCrown: true, memo: 'PCメモ' } };

  const m = smartMergeStates(a, b);
  const pm = m.packs['mhwilds-switch2'];
  assert.deepEqual(pm.equipment.ownedIds.sort(), ['w1', 'w2']);
  assert.equal(pm.materials.ownedQty.m1, 5);
  assert.equal(pm.materials.ownedQty.m2, 2);
  assert.equal(pm.monsterNotes.mon1.huntedCount, 7);
  assert.equal(pm.monsterNotes.mon1.smallCrown, true);
  assert.equal(pm.monsterNotes.mon1.largeCrown, true);
  assert.equal(pm.monsterNotes.mon1.memo, 'スマホメモ\n---\nPCメモ');
});
