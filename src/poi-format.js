import { pickRegionName } from "./region-config.js";

// Unified Nominatim /reverse POI name picker following priority:
// 車站 → 景點 → 地標 → 建築 → 商家(詳細模式附地名) → 道路 → 鄉鎮村里.
export function pickPoiName(j, region, { detailed = false } = {}) {
  if (!j) return null;
  const cls = j.class;
  const type = j.type || '';
  const nd = j.namedetails || {};
  const name = pickRegionName(nd, region, j.name);
  const addr = j.address || {};

  const place = detailed
    ? (addr.suburb || addr.neighbourhood || addr.village || addr.quarter
        || addr.city_district || addr.town || addr.hamlet || null)
    : (addr.village || addr.neighbourhood || addr.suburb || addr.hamlet
        || addr.quarter || addr.city_district || addr.town || null);

  if (cls === 'railway' && /station|halt|tram_stop|subway_entrance/.test(type)) {
    if (name) return /[站駅]$/.test(name) ? name : `${name}站`;
  }
  const leisureRe = detailed ? /park|garden|nature_reserve|stadium/ : /park|garden|nature_reserve/;
  if (cls === 'tourism' || (cls === 'leisure' && leisureRe.test(type))) {
    if (name) return name;
  }
  if (cls === 'historic' || cls === 'man_made') {
    if (name) return name;
  }
  if (cls === 'building' && name) return name;

  if (cls === 'shop' || cls === 'amenity' || cls === 'office' || cls === 'craft') {
    const shopName = name || addr.shop || addr.amenity || null;
    if (shopName) return detailed && place ? `${shopName}・${place}` : shopName;
  }
  if (detailed) {
    if (addr.road) return name && name !== addr.road ? `${name}（${addr.road}）` : addr.road;
  } else if (cls === 'highway' || addr.road) {
    return name || addr.road || null;
  }
  if (place) return place;
  return name || null;
}
