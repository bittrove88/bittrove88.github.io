import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWeaponMaterials,
  resolveCharmMaterials,
  aggregateRequirements,
  recommendLargeMonsters,
  computeCollectionStats
} from '../js/calculator.js';

function makeFixtureData() {
  const weapons = [
    { id: 'w1', name: '鉄大剣', weaponType: 'great_sword', parentId: null, upgradeMaterials: [{ materialId: 'm_ore', qty: 2 }], craftMaterials: null },
    { id: 'w2', name: '火大剣', weaponType: 'great_sword', parentId: 'w1', upgradeMaterials: [{ materialId: 'm_scale', qty: 3 }], craftMaterials: [{ materialId: 'm_scale', qty: 5 }] },
    { id: 'w3', name: '鎖刃大剣', weaponType: 'great_sword', parentId: 'w2', upgradeMaterials: [{ materialId: 'm_gem', qty: 1 }, { materialId: 'm_scale', qty: 1 }], craftMaterials: [{ materialId: 'm_gem', qty: 1 }, { materialId: 'm_scale', qty: 6 }] }
  ];
  const armors = [
    { id: 'a1', name: '護鎖刃ヘルムβ', materials: [{ materialId: 'm_gem', qty: 1 }] }
  ];
  const charms = [
    {
      id: 'c1',
      name: '痛撃の護石',
      levels: [
        { level: 1, materials: [{ materialId: 'm_scale', qty: 2 }] },
        { level: 2, materials: [{ materialId: 'm_gem', qty: 1 }] }
      ]
    }
  ];
  const decorations = [
    { id: 'd1', name: '超心珠Ⅲ', decoType: 'weapon', sourceType: 'ancient_orb_sword', sourceLabel: '古びた珠・剣' }
  ];
  const monsters = [
    { id: 'mon1', name: 'アルシュベルド', unlockStage: 'ch6' }
  ];
  const materials = [
    { id: 'm_ore', name: '鉄鉱石', rarity: 4, sources: [{ monsterId: null, note: '鉱脈' }] },
    { id: 'm_scale', name: '上鱗', rarity: 6, sources: [{ monsterId: 'mon1', part: null }] },
    { id: 'm_gem', name: '宝玉', rarity: 7, sources: [{ monsterId: 'mon1', part: '頭' }] }
  ];
  return {
    meta: { stages: [{ id: 'ch1', order: 1 }, { id: 'ch6', order: 6 }] },
    progress: { phases: [{ id: 'p1', items: [{ id: 'q1' }] }] },
    weapons,
    armors,
    charms,
    decorations,
    monsters,
    materials,
    byId: {
      weapons: new Map(weapons.map((x) => [x.id, x])),
      armors: new Map(armors.map((x) => [x.id, x])),
      charms: new Map(charms.map((x) => [x.id, x])),
      decorations: new Map(decorations.map((x) => [x.id, x])),
      monsters: new Map(monsters.map((x) => [x.id, x])),
      materials: new Map(materials.map((x) => [x.id, x]))
    }
  };
}

test('resolveWeaponMaterials traces unowned ancestors & stops at owned parent', () => {
  const data = makeFixtureData();
  const w3 = data.byId.weapons.get('w3');

  // Unowned chain w1 -> w2 -> w3
  const full = resolveWeaponMaterials(w3, data, new Set(), 'upgrade');
  assert.deepEqual(full.ancestors, ['w2', 'w1']);
  const byMat = Object.fromEntries(full.materials.map((m) => [m.materialId, m.qty]));
  assert.equal(byMat.m_ore, 2);
  assert.equal(byMat.m_scale, 4); // 3 (w2) + 1 (w3)
  assert.equal(byMat.m_gem, 1);

  // Stop when w2 is already owned
  const partial = resolveWeaponMaterials(w3, data, new Set(['w2']), 'upgrade');
  assert.deepEqual(partial.ancestors, []);
  const byMat2 = Object.fromEntries(partial.materials.map((m) => [m.materialId, m.qty]));
  assert.equal(byMat2.m_ore, undefined);
  assert.equal(byMat2.m_scale, 1);

  // Direct craft mode ignores ancestors
  const direct = resolveWeaponMaterials(w3, data, new Set(), 'direct');
  assert.equal(direct.mode, 'direct');
  assert.deepEqual(direct.ancestors, []);
  assert.equal(direct.materials.find((m) => m.materialId === 'm_scale').qty, 6);
});

test('resolveWeaponMaterials handles cyclic parentId safely without infinite loop', () => {
  const data = makeFixtureData();
  data.byId.weapons.get('w1').parentId = 'w3'; // inject cycle
  const res = resolveWeaponMaterials(data.byId.weapons.get('w3'), data, new Set(), 'upgrade');
  assert.ok(res.materials.length > 0);
});

test('resolveCharmMaterials calculates delta levels only', () => {
  const data = makeFixtureData();
  const mats = resolveCharmMaterials(data.byId.charms.get('c1'), 1, 2);
  assert.deepEqual(mats, [{ materialId: 'm_gem', qty: 1 }]);
});

test('aggregateRequirements & recommendLargeMonsters separate craftable, gathering & part breaks', () => {
  const data = makeFixtureData();
  const packState = {
    progress: { completedIds: ['q1'] },
    equipment: {
      ownedIds: ['w2', 'ghost_orphan_id'],
      wishlist: {
        w3: { priority: 'now', craftMode: 'upgrade' },
        a1: { priority: 'later' }
      },
      charmProgress: { c1: { ownedLv: 1, targetLv: 2, priority: 'now' } },
      decorations: { d1: { owned: 0, target: 2 } },
      artianItems: []
    },
    materials: { ownedQty: { m_scale: 1, m_gem: 0 } }
  };

  // Scope 'now' excludes a1 ('later')
  const reqs = aggregateRequirements(data, packState, 'now');
  assert.equal(reqs.materials.find((m) => m.materialId === 'm_gem').needed, 2); // w3 + c1
  assert.equal(reqs.appraisals.length, 1);
  assert.equal(reqs.appraisals[0].shortage, 2);

  const rec = recommendLargeMonsters(data, reqs);
  assert.equal(rec.monsters.length, 1);
  assert.equal(rec.monsters[0].monster.id, 'mon1');
  assert.deepEqual(rec.monsters[0].parts, ['頭']);

  // Stats ignore ghost_orphan_id (never >100%)
  const stats = computeCollectionStats(data, packState);
  assert.equal(stats.wpnOwned, 1);
  assert.ok(stats.eqPct <= 100);
});
