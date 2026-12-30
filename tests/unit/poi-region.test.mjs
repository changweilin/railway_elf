import test from 'node:test';
import assert from 'node:assert/strict';
import { RAIL_DATA } from '../../src/rail-data.js';
import { REGION_DEFAULTS, REGION_NOMINATIM_LANG, pickRegionName } from '../../src/region-config.js';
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

test('pickRegionName honors regional language preference order', () => {
  const nd = { 'name:zh-Hant': '東京', 'name:ja': '東京駅', 'name:en': 'Tokyo' };
  assert.equal(pickRegionName(nd, 'taiwan'), '東京');
  assert.equal(pickRegionName(nd, 'japan'), '東京駅');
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
