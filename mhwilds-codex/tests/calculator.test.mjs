import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWeaponMaterials,
  resolveCharmMaterials,
  getWeaponHuntSummary,
  recommendNextWeapons,
  recommendHuntingGrounds,
  aggregateRequirements,
  getMonsterNeededInfo,
  computeCollectionStats
} from '../js/calculator.js';

function makeFixtureData() {
  const weapons = [
    { id: 'w1', name: '鉄大剣', weaponType: 'great_sword', unlockStage: 'ch1', rarity: 1, parentId: null, upgradeMaterials: [{ materialId: 'm_ore', qty: 2 }], craftMaterials: null },
    { id: 'w2', name: '火大剣', weaponType: 'great_sword', unlockStage: 'ch4', rarity: 5, element: { type: 'fire', value: 250 }, parentId: 'w1', upgradeMaterials: [{ materialId: 'm_scale', qty: 3 }], craftMaterials: [{ materialId: 'm_scale', qty: 5 }] },
    { id: 'w3', name: '鎖刃大剣', weaponType: 'great_sword', unlockStage: 'ch6', rarity: 8, element: { type: 'dragon', value: 300 }, parentId: 'w2', upgradeMaterials: [{ materialId: 'm_gem', qty: 1 }, { materialId: 'm_scale', qty: 1 }], craftMaterials: [{ materialId: 'm_gem', qty: 1 }, { materialId: 'm_scale', qty: 6 }] },
    { id: 'w_bow', name: '鎖刃弓', weaponType: 'bow', unlockStage: 'ch6', rarity: 8, element: { type: 'dragon', value: 220 }, parentId: null, upgradeMaterials: [{ materialId: 'm_scale', qty: 2 }], craftMaterials: null }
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
    { id: 'mon1', name: 'アルシュベルド', unlockStage: 'ch6', weaknesses: { dragon: 3 } }
  ];
  const materials = [
    { id: 'm_ore', name: '鉄鉱石', rarity: 4, sources: [{ monsterId: null, note: '鉱脈' }] },
    { id: 'm_scale', name: '上鱗', rarity: 6, sources: [{ monsterId: 'mon1', rank: 'high', part: null }] },
    { id: 'm_gem', name: '宝玉', rarity: 7, sources: [{ monsterId: 'mon1', rank: 'high', part: '頭' }] }
  ];
  const quests = [
    { id: 'q_ore', title: '採集ツアー：砂原鉱脈', category: 'gathering', stars: '★1', rank: 'low', unlockStage: 'ch1', field: 'windward_plains', monsterIds: [], rewardMaterials: ['m_ore'] },
    { id: 'q_ark', title: 'フリー★7 鎖刃竜', category: 'free', stars: '★7', rank: 'high', unlockStage: 'ch6', field: 'wyveria', monsterIds: ['mon1'], rewardMaterials: ['m_scale', 'm_gem'] }
  ];
  return {
    meta: {
      stages: [{ id: 'ch1', order: 1 }, { id: 'ch4', order: 4 }, { id: 'ch6', order: 6 }],
      fields: { windward_plains: { name: '隔ての砂原' }, wyveria: { name: '竜都の跡形' } }
    },
    progress: { phases: [{ id: 'p1', items: [{ id: 'q1' }] }] },
    weapons,
    armors,
    charms,
    decorations,
    monsters,
    materials,
    quests,
    byId: {
      weapons: new Map(weapons.map((x) => [x.id, x])),
      armors: new Map(armors.map((x) => [x.id, x])),
      charms: new Map(charms.map((x) => [x.id, x])),
      decorations: new Map(decorations.map((x) => [x.id, x])),
      monsters: new Map(monsters.map((x) => [x.id, x])),
      materials: new Map(materials.map((x) => [x.id, x])),
      quests: new Map(quests.map((x) => [x.id, x]))
    }
  };
}

test('resolveWeaponMaterials traces unowned ancestors & stops at owned parent', () => {
  const data = makeFixtureData();
  const w3 = data.byId.weapons.get('w3');

  const full = resolveWeaponMaterials(w3, data, new Set(), 'upgrade');
  assert.deepEqual(full.ancestors, ['w2', 'w1']);
  const byMat = Object.fromEntries(full.materials.map((m) => [m.materialId, m.qty]));
  assert.equal(byMat.m_ore, 2);
  assert.equal(byMat.m_scale, 4);
  assert.equal(byMat.m_gem, 1);

  const partial = resolveWeaponMaterials(w3, data, new Set(['w2']), 'upgrade');
  assert.deepEqual(partial.ancestors, []);
  const byMat2 = Object.fromEntries(partial.materials.map((m) => [m.materialId, m.qty]));
  assert.equal(byMat2.m_ore, undefined);
  assert.equal(byMat2.m_scale, 1);

  const direct = resolveWeaponMaterials(w3, data, new Set(), 'direct');
  assert.equal(direct.mode, 'direct');
  assert.deepEqual(direct.ancestors, []);
  assert.equal(direct.materials.find((m) => m.materialId === 'm_scale').qty, 6);
});

test('resolveWeaponMaterials handles cyclic parentId safely without infinite loop', () => {
  const data = makeFixtureData();
  data.byId.weapons.get('w1').parentId = 'w3';
  const res = resolveWeaponMaterials(data.byId.weapons.get('w3'), data, new Set(), 'upgrade');
  assert.ok(res.materials.length > 0);
});

test('resolveCharmMaterials calculates delta levels only', () => {
  const data = makeFixtureData();
  const mats = resolveCharmMaterials(data.byId.charms.get('c1'), 1, 2);
  assert.deepEqual(mats, [{ materialId: 'm_gem', qty: 1 }]);
});

test('getWeaponHuntSummary surfaces target monsters, parts, materials & topQuests inline', () => {
  const data = makeFixtureData();
  const w3 = data.byId.weapons.get('w3');
  const summary = getWeaponHuntSummary(w3, data, new Set(), 'upgrade');

  assert.equal(summary.monsters.length, 1);
  assert.equal(summary.monsters[0].id, 'mon1');
  assert.deepEqual(summary.monsters[0].parts, ['頭']);
  assert.equal(summary.gathering.length, 1);
  assert.equal(summary.gathering[0].name, '鉄鉱石');
  assert.equal(summary.hasDirectOption, true);
  assert.equal(summary.topQuests.length, 2);
  assert.equal(summary.topQuests[0].quest.id, 'q_ark');
});

test('recommendNextWeapons prioritizes direct upgrades & filters by current story stage', () => {
  const data = makeFixtureData();
  const packState = {
    profile: { currentStage: 'ch6', primaryWeapon: 'great_sword', secondaryWeapon: 'bow' },
    equipment: { ownedIds: ['w2'], wishlist: {} }
  };

  const recs = recommendNextWeapons(data, packState, true, 4);
  assert.equal(recs[0].weapon.id, 'w3');
  assert.equal(recs[0].isDirectUpgrade, true);
  assert.equal(recs[0].reason, '所有武器からすぐ強化可');

  const earlyPack = {
    profile: { currentStage: 'ch4', primaryWeapon: 'great_sword', secondaryWeapon: 'bow' },
    equipment: { ownedIds: ['w1'], wishlist: {} }
  };
  const earlyRecs = recommendNextWeapons(data, earlyPack, true, 4);
  assert.deepEqual(earlyRecs.map((r) => r.weapon.id), ['w2']);
});

test('aggregateRequirements & recommendHuntingGrounds rank quests covering all target materials', () => {
  const data = makeFixtureData();
  const packState = {
    profile: { currentStage: 'ch6', primaryWeapon: 'great_sword', secondaryWeapon: 'bow' },
    progress: { completedIds: ['q1'] },
    equipment: {
      ownedIds: ['ghost_orphan_id'],
      wishlist: {
        w3: { priority: 'now', craftMode: 'upgrade' },
        a1: { priority: 'later' }
      },
      charmProgress: { c1: { ownedLv: 1, targetLv: 2, priority: 'now' } },
      decorations: { d1: { owned: 0, target: 2 } },
      artianItems: []
    },
    materials: { ownedQty: { m_scale: 99, m_gem: 99 } }
  };

  const reqs = aggregateRequirements(data, packState, 'now');
  assert.equal(reqs.materials.find((m) => m.materialId === 'm_gem').needed, 2);
  assert.equal(reqs.monsterHuntPlan.length, 1);
  assert.equal(reqs.monsterHuntPlan[0].monster.id, 'mon1');
  assert.deepEqual(reqs.monsterHuntPlan[0].parts, ['頭']);
  assert.equal(reqs.recommendedHuntingGrounds.length, 2);
  assert.equal(reqs.recommendedHuntingGrounds[0].quest.id, 'q_ark');
  assert.equal(reqs.recommendedHuntingGrounds[0].fieldName, '竜都の跡形');
  assert.deepEqual(reqs.recommendedHuntingGrounds[0].partsToBreak, ['頭']);
  assert.equal(reqs.recommendedHuntingGrounds[1].quest.id, 'q_ore');

  const directRecs = recommendHuntingGrounds(data, reqs.materials, packState, 5);
  assert.equal(directRecs[0].quest.id, 'q_ark');

  const info = getMonsterNeededInfo('mon1', data, reqs);
  assert.deepEqual(info.parts, ['頭']);
  assert.equal(info.materials.length, 2);

  const stats = computeCollectionStats(data, packState);
  assert.equal(stats.wpnOwned, 0);
  assert.ok(stats.eqPct <= 100);
});
