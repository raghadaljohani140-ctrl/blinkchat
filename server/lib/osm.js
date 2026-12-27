// Fills BLINK PLACES with real places from OpenStreetMap (free data; the app credits it on every such place).
import { cfg, VERSION } from '../config.js';
import { all, one, run, tx } from '../db.js';
import { fail, fold, km, log, now } from './util.js';

const TAGS = {
  cafe: ['["amenity"="cafe"]'], restaurant: ['["amenity"="restaurant"]'], fastfood: ['["amenity"="fast_food"]'], sweets: ['["shop"~"^(confectionery|pastry|bakery|chocolate)$"]', '["amenity"="ice_cream"]'],
  shop: ['["shop"~"^(supermarket|convenience|clothes|electronics|mobile_phone|books|perfumery|jewelry|shoes|gift)$"]'], mall: ['["shop"="mall"]'], hotel: ['["tourism"~"^(hotel|apartment|guest_house|hostel)$"]'], fuel: ['["amenity"="fuel"]'],
  gym: ['["leisure"="fitness_centre"]'], health: ['["amenity"~"^(hospital|clinic|pharmacy|doctors|dentist)$"]'], beauty: ['["shop"~"^(beauty|hairdresser)$"]'], park: ['["leisure"="park"]'],
  landmark: ['["tourism"~"^(attraction|museum|viewpoint)$"]', '["historic"]'], mosque: ['["amenity"="place_of_worship"]["religion"="muslim"]'], service: ['["amenity"~"^(bank|post_office|library|car_wash)$"]'],
};
export function query(at, r, cats) {
  const m = Math.round(r * 1000), parts = cats.flatMap((c) => (TAGS[c] || []).map((t) => `nwr${t}["name"](around:${m},${at.lat},${at.lng});`));
  return `[out:json][timeout:25];(${parts.join('')});out center tags 800;`;
}
function catOf(t, cats) {
  const has = (k, re) => re.test(t[k] || '');
  const c = has('amenity', /^cafe$/) ? 'cafe' : has('amenity', /^restaurant$/) ? 'restaurant' : has('amenity', /^fast_food$/) ? 'fastfood' : has('amenity', /^ice_cream$/) || has('shop', /^(confectionery|pastry|bakery|chocolate)$/) ? 'sweets' : has('shop', /^mall$/) ? 'mall' : has('shop', /^(beauty|hairdresser)$/) ? 'beauty' : t.shop ? 'shop'
    : has('tourism', /^(hotel|apartment|guest_house|hostel)$/) ? 'hotel' : has('amenity', /^fuel$/) ? 'fuel' : has('leisure', /^fitness_centre$/) ? 'gym' : has('amenity', /^(hospital|clinic|pharmacy|doctors|dentist)$/) ? 'health' : has('leisure', /^park$/) ? 'park' : has('amenity', /^place_of_worship$/) ? 'mosque' : has('amenity', /^(bank|post_office|library|car_wash)$/) ? 'service' : t.tourism || t.historic ? 'landmark' : null;
  return cats.includes(c) ? c : null;
}
export async function importOsm(at, r, cats, city = '') {
  let j;
  try {
    const res = await fetch(cfg.overpass, { method: 'POST', signal: AbortSignal.timeout(40e3), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': `BLINKCHAT/${VERSION} (${cfg.siteUrl || 'local'})` }, body: 'data=' + encodeURIComponent(query(at, r, cats)) });
    if (!res.ok) { log('overpass', res.status); fail(502, 'osm', res.status === 429 || res.status === 504 ? 'خدمة الخرائط مشغولة. حاول بعد دقيقة.' : `خدمة الخرائط رفضت الطلب (${res.status})`); }
    j = await res.json();
  } catch (e) { if (e.status) throw e; log('overpass failed', String(e?.message || e)); fail(502, 'osm', 'تعذّر الوصول إلى خدمة الخرائط. حاول بعد قليل.'); }
  let added = 0, known = 0;
  tx(() => {
    for (const e of Array.isArray(j.elements) ? j.elements : []) {
      const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, name = String(t['name:ar'] || t.name || '').replace(/\s+/g, ' ').trim().slice(0, 70), cat = catOf(t, cats);
      if (!cat || name.length < 2 || !Number.isFinite(lat) || !Number.isFinite(lng) || !['node', 'way', 'relation'].includes(e.type)) continue;
      const id = `${e.type}/${e.id}`; if (one('SELECT 1 FROM places WHERE osm=?', id)) { known++; continue; }
      const near = all('SELECT name,lat,lng FROM places WHERE lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?', lat - 0.001, lat + 0.001, lng - 0.001, lng + 0.001); if (near.some((p) => fold(p.name) === fold(name) && km(p, { lat, lng }) < 0.1)) { known++; continue; }
      const town = String(t['addr:city'] || city).slice(0, 40), street = String(t['addr:street'] || '').slice(0, 120), site = /^https?:\/\//.test(t.website || '') ? t.website.slice(0, 300) : '';
      run("INSERT INTO places(name,search,category,lat,lng,city,address,phone,website,source,osm,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,'osm',?,'live',?)", name, fold(`${name} ${t.name || ''} ${t['name:en'] || ''} ${town} ${street}`), cat, lat, lng, town, street, String(t.phone || t['contact:phone'] || '').replace(/[^\d+]/g, '').slice(0, 16), site, id, now()); added++;
    }
  });
  return { added, known, found: (j.elements || []).length };
}
