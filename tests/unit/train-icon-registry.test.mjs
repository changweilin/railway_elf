import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRAIN_ICON_REGISTRY,
  TRAIN_ICON_KIND_SIZE,
  trainIconKey,
  resolveTrainIcon,
  trainKindPriority,
} from '../../src/train-icon-registry.js';

test('resolveTrainIcon resolves line overrides including AREX direct and ERL', () => {
  const arexDirect = { line: { id: 'AREX' }, type: 'AREX 직통' };
  assert.equal(trainIconKey(arexDirect, 'korea'), 'korea|AREX|AREX 직통');
  assert.deepEqual(resolveTrainIcon(arexDirect, 'korea'), {
    src: 'assets/train-icons/korea-arex-arex.png',
    kind: 'express',
  });

  const erl = { line: { id: 'ERL-KLIA-Ekspres' }, type: 'ERL' };
  assert.deepEqual(resolveTrainIcon(erl, 'malaysia'), {
    src: 'assets/train-icons/malaysia-erl-klia-ekspres-erl.png',
    kind: 'express',
  });

  assert.equal(resolveTrainIcon({ line: { id: 'UNKNOWN' }, type: 'NO_SUCH_TYPE' }, 'taiwan'), null);
});

test('trainKindPriority preserves visual hierarchy across train kinds', () => {
  const shinkansen = trainKindPriority({ line: { id: 'THSR' }, type: '高鐵' }, 'taiwan');
  const express = trainKindPriority({ line: { id: 'AREX' }, type: 'AREX 직통' }, 'korea');
  const lrt = trainKindPriority({ line: { id: 'Gimpo-Goldline' }, type: '골드라인' }, 'korea');
  const unknown = trainKindPriority({ line: { id: 'X' }, type: 'Y' }, 'taiwan');

  assert.ok(shinkansen > express && express > lrt && lrt > unknown);
  assert.equal(unknown, 0);
});

test('every registry entry kind maps to a positive pixel size in TRAIN_ICON_KIND_SIZE', () => {
  const allEntries = [
    ...Object.values(TRAIN_ICON_REGISTRY.typeFallbacks),
    ...Object.values(TRAIN_ICON_REGISTRY.lineOverrides),
  ];
  assert.ok(allEntries.length > 0);
  for (const entry of allEntries) {
    const size = TRAIN_ICON_KIND_SIZE[entry.kind];
    assert.ok(Number.isFinite(size) && size > 0, `Missing TRAIN_ICON_KIND_SIZE for kind=${entry.kind}`);
  }
});
