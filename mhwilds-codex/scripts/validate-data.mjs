#!/usr/bin/env node
/**
 * scripts/validate-data.mjs — Zero-dependency 6-point data integrity validator
 * 1. JSON syntax & required field types
 * 2. Cross-file ID uniqueness (post base + addon merge)
 * 3. Foreign key checks (skillId, materialId, monsterId, fields, unlockStage, parentId, seriesSkillId, groupSkillId)
 * 4. Weapon parentId DAG cycle detection
 * 5. Charm levels sequence & Armor (seriesId, part) uniqueness
 * 6. Spoiler consistency warnings (equipment unlockStage vs shortest material source stage)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergePackLayers } from '../js/dataLoader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const errors = [];
const warnings = [];

function readJson(relPath) {
  const full = path.join(rootDir, relPath);
  const raw = fs.readFileSync(full, 'utf8');
  return JSON.parse(raw);
}

const registry = readJson('data/registry.json');
for (const bp of registry.basePacks || []) {
  const basePath = bp.path.replace(/^\.\//, '');
  const meta = readJson(`${basePath}/meta.json`);
  const progress = readJson(`${basePath}/${meta.files.progress}`);
  const quests = meta.files.quests ? readJson(`${basePath}/${meta.files.quests}`) : [];
  const layered = meta.files.layered ? readJson(`${basePath}/${meta.files.layered}`) : [];
  const monsters = readJson(`${basePath}/${meta.files.monsters}`);
  const materials = readJson(`${basePath}/${meta.files.materials}`);
  const tips = readJson(`${basePath}/${meta.files.tips}`);
  const charms = readJson(`${basePath}/${meta.files.charms}`);
  const decorations = readJson(`${basePath}/${meta.files.decorations}`);
  const armors = (meta.files.armors || []).flatMap((f) => readJson(`${basePath}/${f}`));
  const weapons = Object.values(meta.files.weaponsByType || {}).flatMap((f) => readJson(`${basePath}/${f}`));

  const addons = (registry.addons || [])
    .filter((a) => a.targetBasePackId === bp.id)
    .map((a) => readJson(a.path.replace(/^\.\//, '')));

  // 2. Cross-file ID uniqueness before merge
  const globalIds = new Map();
  const registerId = (bucket, id) => {
    if (!id || typeof id !== 'string') {
      errors.push(`[${bucket}] missing/invalid id`);
      return;
    }
    if (globalIds.has(id)) {
      errors.push(`Duplicate ID "${id}" in ${bucket} and ${globalIds.get(id)}`);
    } else {
      globalIds.set(id, bucket);
    }
  };
  weapons.forEach((x) => registerId('weapons', x.id));
  armors.forEach((x) => registerId('armors', x.id));
  charms.forEach((x) => registerId('charms', x.id));
  decorations.forEach((x) => registerId('decorations', x.id));
  monsters.forEach((x) => registerId('monsters', x.id));
  materials.forEach((x) => registerId('materials', x.id));
  quests.forEach((x) => registerId('quests', x.id));
  layered.forEach((x) => registerId('layered', x.id));

  const merged = mergePackLayers(
    { meta, progress, quests, layered, monsters, materials, tips, weapons, armors, charms, decorations },
    addons,
    {}
  );

  const stageOrder = new Map((merged.meta.stages || []).map((s) => [s.id, s.order]));
  const skillIds = new Set(Object.keys(merged.meta.skills || {}));
  const fieldIds = new Set(Object.keys(merged.meta.fields || {}));
  const monsterIds = new Set(merged.monsters.map((m) => m.id));
  const materialIds = new Set(merged.materials.map((m) => m.id));
  const armorIds = new Set(merged.armors.map((a) => a.id));
  const weaponMap = new Map(merged.weapons.map((w) => [w.id, w]));

  const checkStage = (ctx, st) => {
    if (!stageOrder.has(st)) errors.push(`[${ctx}] unknown unlockStage: ${st}`);
  };
  const checkSkill = (ctx, sk) => {
    if (sk && !skillIds.has(sk)) errors.push(`[${ctx}] unknown skillId: ${sk}`);
  };
  const checkMat = (ctx, matId) => {
    if (!materialIds.has(matId)) errors.push(`[${ctx}] unknown materialId: ${matId}`);
  };

  // Monsters FK
  for (const m of merged.monsters) {
    checkStage(m.id, m.unlockStage);
    for (const f of m.fields || []) {
      if (!fieldIds.has(f)) errors.push(`[${m.id}] unknown field: ${f}`);
    }
  }

  // Materials FK + shortest stage map
  const matMinStage = new Map();
  for (const m of merged.materials) {
    let minOrd = 1;
    let hasMon = false;
    for (const src of m.sources || []) {
      if (src.monsterId) {
        if (!monsterIds.has(src.monsterId)) {
          errors.push(`[${m.id}] unknown monsterId: ${src.monsterId}`);
        } else {
          const mon = merged.byId.monsters.get(src.monsterId);
          const ord = stageOrder.get(mon.unlockStage) || 1;
          minOrd = hasMon ? Math.min(minOrd, ord) : ord;
          hasMon = true;
        }
      }
    }
    matMinStage.set(m.id, minOrd);
  }

  // Quests FK + Material coverage check
  const coveredMaterials = new Set();
  for (const q of merged.quests || []) {
    checkStage(q.id, q.unlockStage);
    if (!fieldIds.has(q.field)) errors.push(`[${q.id}] unknown field: ${q.field}`);
    for (const mid of q.monsterIds || []) {
      if (!monsterIds.has(mid)) errors.push(`[${q.id}] unknown monsterId: ${mid}`);
    }
    for (const matId of q.rewardMaterials || []) {
      checkMat(q.id, matId);
      coveredMaterials.add(matId);
    }
  }
  for (const mat of merged.materials) {
    if (!coveredMaterials.has(mat.id)) {
      warnings.push(`[QuestCoverage] material ${mat.id} (${mat.name}) is not linked to any quest`);
    }
  }

  // Layered Outfits FK
  for (const lay of merged.layered || []) {
    if (!lay.title) errors.push(`[${lay.id}] missing layered title`);
    for (const pk of ['head', 'chest', 'arms', 'waist', 'legs']) {
      const pt = lay.parts?.[pk];
      if (!pt || !pt.name) errors.push(`[${lay.id}] missing part ${pk}`);
      if (pt?.armorId && !armorIds.has(pt.armorId)) {
        errors.push(`[${lay.id}:${pk}] unknown armorId: ${pt.armorId}`);
      }
    }
  }

  // 4. Weapons FK + DAG cycle check
  for (const w of merged.weapons) {
    checkStage(w.id, w.unlockStage);
    if (w.parentId && !weaponMap.has(w.parentId)) errors.push(`[${w.id}] unknown parentId: ${w.parentId}`);
    for (const s of w.weaponSkills || []) checkSkill(w.id, s.skillId);
    for (const m of [...(w.upgradeMaterials || []), ...(w.craftMaterials || [])]) {
      checkMat(w.id, m.materialId);
      const wOrd = stageOrder.get(w.unlockStage) || 999;
      if ((matMinStage.get(m.materialId) || 1) > wOrd) {
        warnings.push(`[Stage] ${w.id} (${w.unlockStage}) requires later material ${m.materialId}`);
      }
    }
    // Cycle check
    const seen = new Set([w.id]);
    let cur = w.parentId;
    while (cur) {
      if (seen.has(cur)) {
        errors.push(`[DAG Cycle] weapon parentId cycle detected at ${w.id} -> ${cur}`);
        break;
      }
      seen.add(cur);
      cur = weaponMap.get(cur)?.parentId || null;
    }
  }

  // 5. Armors FK + (seriesId, part) uniqueness
  const seriesParts = new Set();
  for (const a of merged.armors) {
    checkStage(a.id, a.unlockStage);
    const spKey = `${a.seriesId}::${a.part}`;
    if (seriesParts.has(spKey)) errors.push(`[Armors] duplicate (seriesId, part): ${spKey}`);
    seriesParts.add(spKey);
    checkSkill(a.id, a.seriesSkillId);
    checkSkill(a.id, a.groupSkillId);
    for (const s of a.armorSkills || []) checkSkill(a.id, s.skillId);
    for (const m of a.materials || []) {
      checkMat(a.id, m.materialId);
      const aOrd = stageOrder.get(a.unlockStage) || 999;
      if ((matMinStage.get(m.materialId) || 1) > aOrd) {
        warnings.push(`[Stage] ${a.id} (${a.unlockStage}) requires later material ${m.materialId}`);
      }
    }
  }

  // 5b. Charms level sequence & FK
  for (const c of merged.charms) {
    checkStage(c.id, c.unlockStage);
    (c.levels || []).forEach((lv, idx) => {
      if (lv.level !== idx + 1) errors.push(`[${c.id}] non-sequential level ${lv.level} at index ${idx}`);
      checkStage(`${c.id}:lv${lv.level}`, lv.unlockStage || c.unlockStage);
      for (const s of lv.skills || []) checkSkill(`${c.id}:lv${lv.level}`, s.skillId);
      for (const m of lv.materials || []) checkMat(`${c.id}:lv${lv.level}`, m.materialId);
    });
  }

  // Decorations FK
  for (const d of merged.decorations) {
    checkStage(d.id, d.unlockStage);
    for (const s of d.skills || []) checkSkill(d.id, s.skillId);
  }

  // Progress & Camps FK
  for (const ph of merged.progress.phases || []) {
    checkStage(ph.id, ph.unlockStage);
    for (const it of ph.items || []) checkStage(it.id, it.unlockStage);
  }
  for (const camp of merged.progress.camps || []) {
    if (!fieldIds.has(camp.field)) errors.push(`[${camp.id}] unknown field: ${camp.field}`);
  }

  console.log(`Validated pack "${bp.id}": ${merged.weapons.length} weapons, ${merged.armors.length} armors, ${merged.charms.length} charms, ${merged.decorations.length} decorations, ${merged.monsters.length} monsters, ${merged.materials.length} materials, ${(merged.quests || []).length} quests, ${(merged.layered || []).length} layered outfits.`);
}

if (warnings.length) {
  console.warn(`Warnings (${warnings.length}):\n  - ` + warnings.join('\n  - '));
}
if (errors.length) {
  console.error(`Validation FAILED (${errors.length} errors):\n  - ` + errors.join('\n  - '));
  process.exit(1);
}
console.log('Data validation PASSED with 0 errors.');
