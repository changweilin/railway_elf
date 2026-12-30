// Canonical 11-region default coordinates & Nominatim locale preferences.

export const REGION_DEFAULTS = {
  taiwan:      { lat: 25.0478, lng: 121.5170 },
  japan:       { lat: 35.6812, lng: 139.7671 },
  korea:       { lat: 37.5547, lng: 126.9706 },
  hongkong:    { lat: 22.2812, lng: 114.1582 },
  china:       { lat: 39.9042, lng: 116.4074 },
  singapore:   { lat: 1.3521,  lng: 103.8198 },
  malaysia:    { lat: 3.1390,  lng: 101.6869 },
  thailand:    { lat: 13.7563, lng: 100.5018 },
  indonesia:   { lat: -6.2000, lng: 106.8167 },
  philippines: { lat: 14.58,   lng: 121.03 },
  vietnam:     { lat: 10.8231, lng: 106.6297 },
};

export const REGION_NOMINATIM_LANG = {
  taiwan:      'zh-TW,ja,en',
  japan:       'ja,zh-TW,en',
  korea:       'ko,en,ja,zh-TW',
  hongkong:    'zh-HK,zh-TW,en',
  china:       'zh-CN,zh-TW,en',
  singapore:   'en,zh-CN,ms,ta',
  malaysia:    'ms,en,zh-CN',
  thailand:    'th,en',
  indonesia:   'id,en',
  philippines: 'en,tl',
  vietnam:     'vi,en',
};

export const REGION_NAME_TAG_PREFS = {
  taiwan:      ['name:zh-Hant', 'name:zh', 'name:ja', 'name:en'],
  japan:       ['name:ja', 'name:zh-Hant', 'name:zh', 'name:en'],
  korea:       ['name:ko', 'name:en', 'name:ja', 'name:zh-Hant'],
  hongkong:    ['name:zh-Hant', 'name:zh', 'name:en'],
  china:       ['name:zh', 'name:zh-Hant', 'name:en'],
  singapore:   ['name:en', 'name:zh', 'name:ms', 'name:ta'],
  malaysia:    ['name:ms', 'name:en', 'name:zh'],
  thailand:    ['name:th', 'name:en'],
  indonesia:   ['name:id', 'name:en'],
  philippines: ['name:en', 'name:tl'],
  vietnam:     ['name:vi', 'name:en'],
};

export function pickRegionName(nd, region, fallbackName) {
  const prefs = REGION_NAME_TAG_PREFS[region] || REGION_NAME_TAG_PREFS.taiwan;
  for (const tag of prefs) {
    if (nd && nd[tag]) return nd[tag];
  }
  return (nd && nd.name) || fallbackName || null;
}
