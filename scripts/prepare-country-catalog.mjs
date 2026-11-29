// Maintainer-only, offline preparation. Normal builds consume the checked-in JSON.
// See docs/country-presets.md for the pinned input files and their licences.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { crc32 } from './lib/archive.mjs';
import { COORDINATE_PRECISION, prepareCityBounds } from './lib/coordinate-bounds.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceDirectory = process.argv[2];
if (!sourceDirectory) throw Error('Pass the directory containing the five source files described in docs/country-presets.md');
const sources = {};
async function source(name) {
  const bytes = await readFile(path.join(sourceDirectory, name));
  sources[name] = createHash('sha256').update(bytes).digest('hex');
  return bytes;
}
function unzip(bytes) {
  if (bytes.length < 22) throw Error('Invalid source ZIP');
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) && bytes.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0 || bytes.readUInt32LE(end) !== 0x06054b50) throw Error('Invalid source ZIP');
  const files = new Map();
  let offset = bytes.readUInt32LE(end + 16);
  for (let index = 0; index < bytes.readUInt16LE(end + 10); index++) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50) throw Error('Invalid source ZIP directory');
    const method = bytes.readUInt16LE(offset + 10);
    const size = bytes.readUInt32LE(offset + 20);
    const nameSize = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 46, offset + 46 + nameSize).toString('utf8');
    const local = bytes.readUInt32LE(offset + 42);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const compressed = bytes.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw Error('Unsupported source ZIP compression');
    const data = method === 8 ? inflateRawSync(compressed) : compressed;
    if (data.length !== bytes.readUInt32LE(offset + 24) || crc32(data) !== bytes.readUInt32LE(offset + 16)) throw Error('Corrupt source ZIP entry');
    files.set(name, data);
    offset += 46 + nameSize + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
  return files;
}
function table(text) {
  return text.split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => line.split('\t'));
}
function inRing(point, ring) {
  const [x, y] = point;
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const [ax, ay] = ring[index], [bx, by] = ring[previous];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
function inPolygon(point, polygon) {
  return inRing(point, polygon[0]) && !polygon.slice(1).some(ring => inRing(point, ring));
}
function polygons(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  throw Error('Unsupported geometry ' + geometry.type);
}
function bounds(polygon) {
  return polygon[0].reduce(([west, south, east, north], [x, y]) => [Math.min(west, x), Math.min(south, y), Math.max(east, x), Math.max(north, y)], [180, 90, -180, -90]);
}
const countryRows = table((await source('countries')).toString());
const cityRows = table([...unzip(await source('cities')).values()][0].toString());
const borderData = JSON.parse([...unzip(await source('borders')).values()][0]);
const borders = new Map(borderData.features.map(feature => [String(feature.properties.geoNameId), polygons(feature.geometry)]));
const urbanData = JSON.parse(await source('urban'));
const urban = urbanData.features.flatMap(feature => polygons(feature.geometry)).map(polygon => ({ polygon, box: bounds(polygon) }));
const keyboardFiles = unzip(await source('keyboards'));

// Explicit regional choices where the first GeoNames language is unsuitable
// for a general-purpose desktop locale or where a regional map is customary.
const primary = { AF: 'fa-AF', CM: 'fr-CM', ER: 'ti-ER', HT: 'fr-HT', MG: 'fr-MG', MH: 'en-MH', MV: 'en-MV', MW: 'en-MW', NR: 'en-NR', NU: 'en-NU', PW: 'en-PW', SG: 'en-SG', TK: 'en-TK', TL: 'pt-TL', TV: 'en-TV', TW: 'zh-TW', VA: 'it-VA', VU: 'en-VU', WF: 'fr-WF', WS: 'en-WS', XK: 'sq-XK', CH: 'de-CH', NO: 'nb-NO' };
const languageMaps = {
  ar: 'ar', az: 'az-extended', be: 'be', bg: 'bg', bn: 'bn', bs: 'sr-Latn', ca: 'es', cs: 'cs', da: 'da', de: 'de', dv: 'dv', dz: 'dz', el: 'el', en: 'en', es: 'es-419', et: 'et', fa: 'fa-extended', fi: 'fi', fo: 'fo', fr: 'fr', he: 'he', hr: 'hr', hu: 'hu', hy: 'hy', is: 'is', it: 'it', ja: 'ja', ka: 'ka', kk: 'kk', kl: 'kl', km: 'km', ko: 'ko', ky: 'ky', lb: 'lb', lo: 'lo', lt: 'lt', lv: 'lv', mk: 'mk', mn: 'mn', mt: 'mt', my: 'my', nb: 'nb', ne: 'ne', nl: 'nl', pl: 'pl-extended', ps: 'ps', pt: 'pt-PT', ro: 'ro', ru: 'ru', si: 'si', sk: 'sk', sl: 'sl', sq: 'sq', sr: 'sr', sv: 'sv', tg: 'tg', th: 'th', ti: 'en', tk: 'tk', tr: 'tr', uk: 'uk', ur: 'ur', uz: 'en', vi: 'vi', zh: 'zh'
};
// US physical maps are common with these Latin-alphabet desktop languages.
for (const language of ['am', 'ber', 'bi', 'ch', 'fil', 'fj', 'id', 'mi', 'ms', 'na', 'ny', 'rn', 'rw', 'sm', 'so', 'st', 'sw', 'tet', 'to', 'tpi', 'tvl', 'ty']) languageMaps[language] = 'en';
const regionMaps = { BR: 'pt', CH: 'de-CH', ES: 'es', GB: 'en-GB', IE: 'en-GB', IN: 'en-IN', NZ: 'en', ZA: 'en', AU: 'en', CA: 'en', BE: 'nl-BE', CN: 'zh', HK: 'zh-HK', MO: 'zh-MO', TW: 'zh-Hant', SG: 'zh-SG', MA: 'ar-azerty', DZ: 'ar-azerty', TN: 'ar-azerty' };
languageMaps.hr = 'sl';
languageMaps.no = 'nb';
// Stable GeoNames IDs keep these variants independent of spelling changes.
const cityLocales = {
  '6077243': ['fr-CA', 'fr-CA'], // Montréal
  '6325494': ['fr-CA', 'fr-CA'], // Québec
  '2660646': ['fr-CH', 'fr-CH'], // Geneva
  '2659994': ['fr-CH', 'fr-CH'], // Lausanne
  '2659836': ['it-CH', 'fr-CH'], // Lugano
  '2800866': ['fr-BE', 'fr-BE'] // Brussels
};
const namesEn = new Intl.DisplayNames('en', { type: 'region' });
const namesRu = new Intl.DisplayNames('ru', { type: 'region' });
const languagesEn = new Intl.DisplayNames('en', { type: 'language' });
const languagesRu = new Intl.DisplayNames('ru', { type: 'language' });
const layoutSources = new Set();
const existingLayouts = { en: 'us-qwerty', de: 'de-qwertz', ru: 'ru-jcuken' };
const countries = [], unavailable = [], geometryCountries = {}, geometryCities = {};
const selectedSeeds = new Map();
const obsolete = new Set(['AN', 'CS']);
const expandedMinimumPopulation = { CN: 1_000_000, US: 250_000, CA: 100_000, NL: 100_000 };
const unavailableExpandedCities = [];
const extraFeatureCityIds = new Set(['2747373']); // The Hague is PPLG in the pinned source.
const excludedSubcityIds = new Set([
  '5110266', '5110302', '5125771', '5133273', '5139568', // New York boroughs.
  '5950268' // Etobicoke, now part of Toronto.
]);
for (const row of countryRows) {
  const code = row[0];
  if (obsolete.has(code)) continue;
  const border = borders.get(row[16]);
  const minimumPopulation = expandedMinimumPopulation[code];
  const candidates = cityRows.filter(city => city[8] === code &&
    (['PPL', 'PPLC', 'PPLA', 'PPLA2', 'PPLA3'].includes(city[7]) || extraFeatureCityIds.has(city[0])) &&
    (!minimumPopulation || Number(city[14]) >= minimumPopulation) && !excludedSubcityIds.has(city[0]))
    .sort((a, b) => Number(b[14]) - Number(a[14]) || Number(a[0]) - Number(b[0]));
  const cities = [];
  for (const city of candidates) {
    if (!minimumPopulation && cities.length === 3) break;
    const latitude = Number(city[4]), longitude = Number(city[5]);
    if (!minimumPopulation && cities.some(entry => { const seed = selectedSeeds.get(entry.id); return Math.hypot(seed.latitude - latitude, seed.longitude - longitude) < 0.15; })) continue;
    let tag = primary[code] ?? row[15].split(',')[0];
    if (!tag) continue;
    let locale = Intl.getCanonicalLocales(tag)[0];
    if (!new Intl.Locale(locale).region) locale = new Intl.Locale(locale, { region: code }).toString();
    let layoutSource = regionMaps[code] ?? languageMaps[new Intl.Locale(locale).language];
    const override = cityLocales[city[0]];
    if (override) [locale, layoutSource] = override;
    if (code === 'CA' && city[10] === '10') [locale, layoutSource] = ['fr-CA', 'fr-CA'];
    if (!layoutSource || !Intl.DateTimeFormat.supportedLocalesOf([locale]).length) throw Error('Specify desktop locale/map for ' + code + ' ' + locale);
    new Intl.DateTimeFormat('en', { timeZone: city[17] });
    const nearUrban = urban.filter(({ box: [west, south, east, north] }) => longitude >= west - 0.005 && longitude <= east + 0.005 && latitude >= south - 0.005 && latitude <= north + 0.005);
    const points = [];
    const usedBorders = new Set(), usedUrban = new Set();
    // Deterministic grid of candidates within approximately 350 m of the
    // recorded city centre. Only points in both source polygons are retained.
    const offsets = [0, -0.0005, 0.0005, -0.001, 0.001, -0.002, 0.002, -0.003, 0.003];
    for (const dy of offsets) for (const dx of offsets) {
      if (points.length >= 8) continue;
      const lat = Number((latitude + dy).toFixed(5));
      const lon = Number((longitude + dx / Math.max(0.2, Math.cos(latitude * Math.PI / 180))).toFixed(5));
      const point = [lon, lat];
      const countryPolygon = border?.find(polygon => inPolygon(point, polygon));
      const cityPolygon = nearUrban.find(({ polygon }) => inPolygon(point, polygon));
      if (countryPolygon && cityPolygon) {
        points.push({ latitude: lat, longitude: lon }); usedBorders.add(countryPolygon); usedUrban.add(cityPolygon.polygon);
      }
    }
    // For small settlements missing from the generalized urban layer, keep
    // candidates within 8 m of the recorded centre and inside the country.
    if (!points.length) {
      const countryPolygon = border?.find(polygon => inPolygon([longitude, latitude], polygon));
      if (!countryPolygon) {
        if (minimumPopulation) unavailableExpandedCities.push({ country: code, id: city[0], name: city[1], reason: 'No candidate inside the source country boundary near the recorded centre' });
        continue;
      }
      for (const dy of [0, -0.00004, 0.00004]) for (const dx of [0, -0.00004, 0.00004]) {
        if (points.length >= 8) continue;
        const lat = Number((latitude + dy).toFixed(5));
        const lon = Number((longitude + dx / Math.max(0.2, Math.cos(latitude * Math.PI / 180))).toFixed(5));
        const polygon = border.find(polygon => inPolygon([lon, lat], polygon));
        if (polygon) { points.push({ latitude: lat, longitude: lon }); usedBorders.add(polygon); }
      }
    }
    layoutSources.add(layoutSource);
    const language = new Intl.Locale(locale).language;
    // These temporary seeds only locate a safe rectangle during preparation;
    // the installed extension stores ranges and generates new numeric values.
    const coordinateBounds = prepareCityBounds({ anchor: [longitude, latitude], seeds: points, countries: [...usedBorders], urban: [...usedUrban] });
    const entry = { id: city[0], name: city[1], population: Number(city[14]), locale, languages: [locale, language], timeZone: city[17], keyboardLayout: existingLayouts[layoutSource] ?? 'cldr-' + layoutSource.toLowerCase(), coordinateBounds };
    selectedSeeds.set(entry.id, points[0]);
    cities.push(entry);
    geometryCities[entry.id] = { anchor: [longitude, latitude], method: usedUrban.size ? 'urban-polygon' : 'settlement-centre', urban: [...usedUrban] };
    geometryCountries[code] ??= [];
    for (const polygon of usedBorders) if (!geometryCountries[code].includes(polygon)) geometryCountries[code].push(polygon);
  }
  if (!cities.length) { unavailable.push({ code, name: row[4], reason: candidates.length ? 'No centre inside the source country boundary' : 'No qualifying populated settlement in source' }); continue; }
  countries.push({ code, names: { en: namesEn.of(code), ru: namesRu.of(code) }, cities });
}

const xml = new JSDOM('', { contentType: 'text/html' });
const parser = new xml.window.DOMParser();
const codeRows = [
  ['E', 0, 'Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal'],
  ['D', 1, 'KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight'],
  ['C', 1, 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Backslash'],
  ['B', 0, 'IntlBackslash KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash IntlRo'],
  ['A', 3, 'Space']
];
const codes = new Map(codeRows.flatMap(([row, first, keys]) => keys.split(' ').map((code, index) => [row + String(first + index).padStart(2, '0'), code])));
const keyboards = [];
for (const locale of [...layoutSources].sort()) {
  if (existingLayouts[locale]) continue;
  const name = [...keyboardFiles.keys()].find(name => name.startsWith('keyboards/windows/') && name.slice(18).replace('-t-k0-windows', '') === locale + '.xml');
  const bytes = keyboardFiles.get(name);
  if (!bytes) throw Error('Missing keyboard ' + name);
  const document = parser.parseFromString(bytes.toString(), 'application/xml');
  const keyMap = [...document.querySelectorAll('keyMap')].find(map => !map.hasAttribute('modifiers'));
  if (!keyMap) throw Error('No unmodified key map in ' + name);
  const entries = [...keyMap.querySelectorAll('map')].map(map => {
    const code = codes.get(map.getAttribute('iso'));
    if (!code) throw Error('Unmapped physical key in ' + name + ': ' + map.getAttribute('iso'));
    const value = map.getAttribute('to').replace(/\\u\{([0-9a-f ]+)\}/gi, (_, codes) => codes.split(' ').map(code => String.fromCodePoint(parseInt(code, 16))).join(''));
    return [code, value];
  });
  const language = new Intl.Locale(locale).language;
  keyboards.push({ id: 'cldr-' + locale.toLowerCase(), labels: { en: languagesEn.of(language) + ' — ' + document.querySelector('name').getAttribute('value'), ru: languagesRu.of(language) + ' — ' + document.querySelector('name').getAttribute('value') }, source: name, entries });
}
xml.window.close();
// A published schema's enum is immutable. Review a catalogue change before
// writing outputs if it introduces a keyboard ID outside the current schema.
const schema = JSON.parse(await readFile(path.join(root, 'schemas/oboro-config.v4.schema.json'), 'utf8'));
const expectedIds = ['native', 'us-qwerty', 'de-qwertz', 'ru-jcuken', ...keyboards.map(keyboard => keyboard.id)];
if (JSON.stringify(schema.$defs.profile.properties.keyboardLayout.enum) !== JSON.stringify(expectedIds)) {
  throw Error('Keyboard enum differs from schema v4. Review schema compatibility before preparing a new catalogue.');
}
await mkdir(path.join(root, 'src/countries'), { recursive: true });
await mkdir(path.join(root, 'tests/fixtures/countries'), { recursive: true });
await writeFile(path.join(root, 'src/countries/catalog.json'), JSON.stringify({ version: 2, coordinatePrecision: COORDINATE_PRECISION, countries }, null, 2) + '\n');
await writeFile(path.join(root, 'src/keyboard/country-layouts.json'), JSON.stringify(keyboards, null, 2) + '\n');
await writeFile(path.join(root, 'tests/fixtures/countries/geometry.json'), JSON.stringify({ countries: geometryCountries, cities: geometryCities }) + '\n');
await writeFile(path.join(root, 'src/countries/sources.json'), JSON.stringify({ version: 2, date: '2026-11-29', coordinatePrecision: COORDINATE_PRECISION, sha256: sources,
  selection: { defaultCityLimit: 3, expandedMinimumPopulation, extraFeatureCityIds: [...extraFeatureCityIds], excludedSubcityIds: [...excludedSubcityIds] },
  countries: countries.length, cities: countries.reduce((count, country) => count + country.cities.length, 0), unavailableExpandedCities, unavailable }, null, 2) + '\n');
console.log(JSON.stringify({ countries: countries.length, cities: Object.keys(geometryCities).length, keyboards: keyboards.length, settlementCentres: Object.values(geometryCities).filter(city => city.method === 'settlement-centre').length, unavailable }, null, 2));
