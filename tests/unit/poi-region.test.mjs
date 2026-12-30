import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_DATA } from '../../src/rail-data.js';
import { REGION_DEFAULTS, REGION_NOMINATIM_LANG, REGION_GROUPS, pickRegionName } from '../../src/region-config.js';
import { pickPoiName } from '../../src/poi-format.js';

test('REGION_DEFAULTS covers every region in RAIL_DATA with valid coordinates', () => {
  for (const key of Object.keys(RAIL_DATA)) {
    const def = REGION_DEFAULTS[key];
    assert.ok(def, `Missing REGION_DEFAULTS for ${key}`);
    assert.ok(Number.isFinite(def.lat) && def.lat >= -90 && def.lat <= 90);
    assert.ok(Number.isFinite(def.lng) && def.lng >= -180 && def.lng <= 180);
    assert.ok(REGION_NOMINATIM_LANG[key], `Missing REGION_NOMINATIM_LANG for ${key}`);
  }
});

test('REGION_GROUPS covers every region in RAIL_DATA exactly once', () => {
  const seen = new Set();
  for (const group of REGION_GROUPS) {
    assert.ok(group.label && group.regions.length > 0);
    for (const [key, label] of group.regions) {
      assert.ok(label, `Missing label for ${key}`);
      assert.ok(!seen.has(key), `Duplicate region ${key} in REGION_GROUPS`);
      seen.add(key);
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(RAIL_DATA).sort());
});

test('pickRegionName honors regional language preference order', () => {
  const nd = { 'name:zh-Hant': '東京', 'name:ja': '東京駅', 'name:en': 'Tokyo' };
  assert.equal(pickRegionName(nd, 'taiwan'), '東京');
  assert.equal(pickRegionName(nd, 'japan'), '東京駅');
  assert.equal(pickRegionName({ 'name:de': 'München Hbf', 'name:en': 'Munich Central' }, 'germany'), 'München Hbf');
  assert.equal(pickRegionName({ 'name:fr': 'Lyon Part-Dieu', 'name:en': 'Lyon Part-Dieu Station' }, 'france'), 'Lyon Part-Dieu');
  assert.equal(pickRegionName({ 'name:en': "London King's Cross", 'name:cy': 'Llundain' }, 'uk'), "London King's Cross");
  assert.equal(pickRegionName({ 'name:nl': 'Rotterdam Centraal', 'name:en': 'Rotterdam Central' }, 'netherlands'), 'Rotterdam Centraal');
  assert.equal(pickRegionName({ 'name:en': 'New Delhi', 'name:hi': 'नई दिल्ली' }, 'india'), 'New Delhi');
  assert.equal(pickRegionName({ 'name:sv': 'Stockholm C', 'name:en': 'Stockholm Central' }, 'scandinavia'), 'Stockholm C');
  assert.equal(pickRegionName({ name: 'Fallback' }, 'taiwan'), 'Fallback');
});

test('pickPoiName formats railway stations and detailed shop names properly', () => {
  assert.equal(
    pickPoiName({ class: 'railway', type: 'station', name: '台北' }, 'taiwan'),
    '台北站',
  );
  assert.equal(
    pickPoiName({ class: 'railway', type: 'station', name: '東京駅' }, 'japan'),
    '東京駅',
  );
  assert.equal(
    pickPoiName({
      class: 'shop',
      type: 'coffee',
      name: 'Blue Bottle',
      address: { suburb: '信義區' },
    }, 'taiwan', { detailed: true }),
    'Blue Bottle・信義區',
  );
  assert.equal(
    pickPoiName({ class: 'place', type: 'suburb', address: { village: '中正里' } }, 'taiwan'),
    '中正里',
  );
});
