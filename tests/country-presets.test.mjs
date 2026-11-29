import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { optionsPage } from './helpers/options-page.mjs';
import { keyboardPage } from './helpers/keyboard-page.mjs';
import { runtimePage } from './helpers/runtime-page.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundle = await build({ stdin: { contents: "export * from './src/countries/presets.ts'; export * from './src/profile/index.ts'; export * from './src/config/format.ts';", resolveDir: root }, bundle: true, write: false, format: 'esm', logLevel: 'silent' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text + '\n//# sourceURL=oboro-country-test.mjs\n').toString('base64'));
const geometry = JSON.parse(await readFile(new URL('./fixtures/countries/geometry.json', import.meta.url), 'utf8'));
const schema = JSON.parse(await readFile(new URL('../schemas/oboro-config.v4.schema.json', import.meta.url), 'utf8'));
const citySelection = JSON.parse(await readFile(new URL('../src/countries/sources.json', import.meta.url), 'utf8'));
const beforeExpansion = JSON.parse(await readFile(new URL('./fixtures/countries/before-major-city-expansion.json', import.meta.url), 'utf8'));
const uiPreferences = { language: 'en', theme: 'system' };
const fields = ['name', 'latitude', 'longitude', 'languages', 'locale', 'timeZone', 'keyboardLayout'];
const values = ui => Object.fromEntries(fields.map(name => [name, ui.query(`[name="${name}"]`).value]));
const withinCity = (city, point) => ['latitude', 'longitude'].every(key => point[key] >= city.coordinateBounds[key].min && point[key] <= city.coordinateBounds[key].max);
function selectCountry(ui, code) {
  const select = ui.query('#profile-country'); select.value = code;
  select.dispatchEvent(new ui.window.Event('change', { bubbles: true }));
}
function selectCity(ui, id) {
  const select = ui.query('#profile-city'); select.value = id;
  select.dispatchEvent(new ui.window.Event('change', { bubbles: true }));
}

test('major-city expansion changes only CN/US/CA/NL and preserves every pre-existing city record', () => {
  const expanded = new Set(['CN', 'US', 'CA', 'NL']);
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  assert.deepEqual(api.COUNTRY_PRESETS.map(country => country.code), beforeExpansion.countryCodes);
  assert.equal(hash(api.COUNTRY_PRESETS.filter(country => !expanded.has(country.code))), beforeExpansion.otherCountriesHash);
  const byId = new Map(api.COUNTRY_PRESETS.flatMap(country => country.cities.map(city => [city.id, city])));
  for (const [id, expected] of Object.entries(beforeExpansion.oldCities)) assert.equal(hash(byId.get(id)), expected, id);
});

test('expanded countries contain major cities, preserve their zones and use French settings throughout Quebec', () => {
  const expectedCounts = { CN: 179, US: 85, CA: 65, NL: 25 };
  const examples = {
    CN: ['Beijing', 'Guangzhou', 'Shenzhen', 'Tianjin', 'Wuhan', 'Xi’an', 'Hangzhou', 'Nanjing'],
    US: ['Houston', 'Phoenix', 'Philadelphia', 'San Diego', 'Dallas', 'San Francisco', 'Seattle', 'Denver', 'Washington', 'Boston', 'Miami', 'Honolulu', 'Anchorage'],
    CA: ['Ottawa', 'Edmonton', 'Winnipeg', 'Vancouver', 'Québec', 'Halifax', 'Gatineau', 'Saskatoon', 'Sherbrooke'],
    NL: ['The Hague', 'Eindhoven', 'Groningen', 'Tilburg', 'Haarlem', 'Maastricht']
  };
  for (const [code, count] of Object.entries(expectedCounts)) {
    const country = api.COUNTRY_PRESETS.find(country => country.code === code);
    assert.equal(country.cities.length, count, code);
    for (const name of examples[code]) assert.ok(country.cities.some(city => city.name === name), `${code}/${name}`);
    for (const city of country.cities) assert.equal(citySelection.selection.excludedSubcityIds.includes(city.id), false);
  }
  const canada = api.COUNTRY_PRESETS.find(country => country.code === 'CA');
  for (const name of ['Montréal', 'Québec', 'Laval', 'Gatineau', 'Sherbrooke']) {
    const city = canada.cities.find(city => city.name === name);
    assert.equal(city.locale, 'fr-CA', name); assert.deepEqual(city.languages, ['fr-CA', 'fr']);
    assert.equal(city.keyboardLayout, 'cldr-fr-ca');
  }
  assert.equal(citySelection.cities, 1007);
  assert.deepEqual(new Set(citySelection.unavailableExpandedCities.map(city => city.id)), new Set(['1790645', '5520993', '6136944']));
});

test('every city can be chosen only within its own country and generates coordinates within its own ranges', () => {
  for (const country of api.COUNTRY_PRESETS) for (const city of country.cities) {
    const selection = api.countryProfile(country.code, '123', 'en', city.id);
    assert.equal(selection.city, city);
    assert.equal(selection.draft.name, '123');
    assert.equal(selection.draft.timeZone, city.timeZone);
    assert.equal(selection.draft.locale, city.locale);
    assert.deepEqual(selection.draft.languages, city.languages);
    assert.equal(selection.draft.keyboardLayout, city.keyboardLayout);
    assert.ok(withinCity(city, selection.draft.geolocation));
  }
  assert.throws(() => api.countryProfile('DE', '', 'en', '5128581'), /не относится/);
  assert.throws(() => api.countryProfile('US', '', 'en', 'missing-city'), /не относится/);
  assert.throws(() => api.countryProfile('XX', '', 'en', '5128581'), /Неизвестная страна/);
});

test('country and city dropdowns stay linked, fill city-specific values offline and preserve editable names', async t => {
  const ui = optionsPage({ language: null }); t.after(ui.close); await ui.flush();
  for (const key of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) ui.window[key] = () => { throw Error('Network request during city selection'); };
  const selector = ui.query('#profile-city');
  assert.equal(selector.disabled, true); assert.equal(selector.options.length, 1);
  selectCountry(ui, 'US');
  assert.equal(selector.disabled, false);
  const us = api.COUNTRY_PRESETS.find(country => country.code === 'US');
  assert.deepEqual([...selector.options].slice(1).map(option => option.value), us.cities.map(city => city.id));
  for (const city of us.cities) {
    selectCity(ui, city.id);
    assert.equal(ui.query('[name="timeZone"]').value, city.timeZone);
    assert.equal(ui.query('[name="locale"]').value, city.locale);
    assert.ok(ui.query('[name="name"]').value.endsWith(city.name));
    assert.ok(withinCity(city, { latitude: Number(ui.query('[name="latitude"]').value), longitude: Number(ui.query('[name="longitude"]').value) }));
  }
  ui.set('name', '123'); selectCountry(ui, 'CA'); selectCity(ui, '6077243');
  assert.equal(ui.query('[name="name"]').value, '123');
  assert.equal(ui.query('[name="locale"]').value, 'fr-CA');
  assert.equal(ui.query('[name="timeZone"]').value, 'America/Toronto');
  assert.equal([...selector.options].some(option => option.value === '5128581'), false);
  const before = values(ui); selectCountry(ui, '');
  assert.equal(selector.disabled, true); assert.equal(selector.options.length, 1);
  assert.deepEqual(values(ui), before);
  assert.equal(ui.messages.filter(message => message.operation === 'save').length, 0);
  assert.equal(ui.calls.includes('permission.request'), false);
});

test('explicit city generates two coordinates; language, save and export reuse the edited values', async t => {
  const ui = optionsPage({ language: null }); t.after(ui.close); await ui.flush();
  let draws = 0; ui.window.crypto.getRandomValues = array => { array[0] = draws++; return array; };
  selectCountry(ui, 'US'); assert.equal(draws, 3);
  selectCity(ui, '4887398'); assert.equal(draws, 5);
  const before = values(ui);
  const language = ui.query('[data-language-select]'); language.value = 'ru'; language.dispatchEvent(new ui.window.Event('change'));
  assert.equal(ui.query('#profile-city').value, '4887398'); assert.equal(draws, 5);
  assert.deepEqual(values(ui), before);
  ui.set('longitude', '0'); ui.set('languages', '');
  ui.click('#save-profile'); await ui.flush();
  assert.equal(draws, 5); assert.equal(ui.query('#profile-city').disabled, true);
  const saved = ui.snapshot().regionalProfile;
  assert.equal(saved.timeZone, 'America/Chicago'); assert.equal(saved.geolocation.longitude, 0);
  assert.equal(Object.hasOwn(saved, 'languages'), false);
  const exported = await ui.control('config.export', { ui: uiPreferences });
  assert.equal(exported.ok, true); assert.equal(draws, 5);
  assert.equal(exported.result.config.profile.timeZone, 'America/Chicago');
  for (const key of ['city', 'cityId', 'country', 'countryCode', 'summerTime', 'winterTime', 'utcOffset']) assert.equal(Object.hasOwn(exported.result.config.profile, key), false);
});
// Winding-number containment independently checks generated range corners.
function inRing([x, y], ring) {
  let winding = 0;
  for (let index = 0; index < ring.length - 1; index++) {
    const [ax, ay] = ring[index], [bx, by] = ring[index + 1];
    const side = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
    if (ay <= y && by > y && side > 0) winding++;
    if (ay > y && by <= y && side < 0) winding--;
  }
  return winding !== 0;
}
const inPolygon = (point, polygon) => inRing(point, polygon[0]) && !polygon.slice(1).some(ring => inRing(point, ring));

test('every offline country has valid profiles and city ranges inside its boundary near a recorded city', () => {
  assert.equal(api.COUNTRY_PRESETS.length, 242);
  assert.equal(new Set(api.COUNTRY_PRESETS.map(country => country.code)).size, 242);
  for (const country of api.COUNTRY_PRESETS) {
    assert.ok(country.names.en && country.names.ru, country.code);
    const minimumPopulation = { CN: 1000000, US: 250000, CA: 100000, NL: 100000 }[country.code];
    assert.ok(country.cities.length >= 1);
    if (minimumPopulation) assert.ok(country.cities.every(city => city.population >= minimumPopulation), country.code);
    else assert.ok(country.cities.length <= 3, country.code);
    for (const city of country.cities) {
      const witness = geometry.cities[city.id];
      assert.ok(city.name && witness, country.code);
      assert.equal(Object.hasOwn(city, 'points'), false);
      const bounds = city.coordinateBounds;
      assert.ok(bounds.latitude.min < bounds.latitude.max && bounds.longitude.min < bounds.longitude.max);
      const probes = [bounds.latitude.min, bounds.latitude.max].flatMap(latitude => [bounds.longitude.min, bounds.longitude.max].map(longitude => ({latitude,longitude})));
      probes.push(api.generateCoordinates(bounds));
      for (const point of probes) {
        const position = [point.longitude, point.latitude];
        assert.ok(geometry.countries[country.code].some(polygon => inPolygon(position, polygon)), `${country.code}/${city.name} country boundary`);
        const latitudeDistance = Math.abs(point.latitude - witness.anchor[1]) * 111320;
        const longitudeDistance = Math.abs(point.longitude - witness.anchor[0]) * 111320 * Math.cos(point.latitude * Math.PI / 180);
        assert.ok(Math.hypot(latitudeDistance, longitudeDistance) < 500, city.name);
        if (witness.method === 'urban-polygon') assert.ok(witness.urban.some(polygon => inPolygon(position, polygon)), city.name + ' urban boundary');
        else assert.ok(Math.hypot(latitudeDistance, longitudeDistance) < 8, city.name + ' settlement centre');
        api.parseProfileDraft({ name: country.names.en, geolocation: point, locale: city.locale, languages: city.languages, timeZone: city.timeZone, keyboardLayout: city.keyboardLayout });
      }
    }
  }
  assert.deepEqual(new Set(schema.$defs.profile.properties.keyboardLayout.enum), new Set(api.KEYBOARD_LAYOUT_IDS));
  const geneva = api.COUNTRY_PRESETS.find(country => country.code === 'CH').cities.find(city => city.id === '2660646');
  assert.equal(geneva.locale, 'fr-CH'); assert.equal(geneva.keyboardLayout, 'cldr-fr-ch');
});

test('country dropdown fills every input offline for every listed country without saving or granting access', async t => {
  const ui = optionsPage({ language: null }); t.after(ui.close); await ui.flush();
  for (const key of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) ui.window[key] = () => { throw Error('Network request during country selection'); };
  assert.equal(ui.query('#profile-country').options.length, api.COUNTRY_PRESETS.length + 1);
  for (const country of api.COUNTRY_PRESETS) {
    selectCountry(ui, country.code);
    const city = ui.query('#profile-city');
    assert.equal(city.options.length, country.cities.length + 1);
    assert.ok(country.cities.some(entry => entry.id === city.value), country.code);
    for (const name of fields) assert.notEqual(ui.query(`[name="${name}"]`).value, '', country.code + ' ' + name);
    assert.equal(ui.query('[aria-invalid="true"]'), null, country.code);
  }
  assert.equal(Object.hasOwn(ui.snapshot(), 'regionalProfile'), false);
  assert.equal(ui.messages.filter(message => message.operation === 'save').length, 0);
  assert.equal(ui.calls.includes('permission.request'), false);
  assert.equal(ui.query('#apply-profile').disabled, true);
});

test('manual name and edits persist through language changes and saving; randomness is consumed only on selection', async t => {
  const ui = optionsPage({ language: null }); t.after(ui.close); await ui.flush();
  let draws = 0;
  ui.window.crypto.getRandomValues = array => { array[0] = draws++; return array; };
  ui.set('name', '123'); selectCountry(ui, 'DE');
  assert.equal(draws, 3); assert.equal(ui.query('[name="name"]').value, '123');
  assert.match(ui.query('#profile-save-feedback').textContent, /Selected city/);
  for (const [name, value] of Object.entries({ latitude: '0', longitude: '', languages: '', locale: '', timeZone: '', keyboardLayout: 'native' })) ui.set(name, value);
  const before = values(ui);
  const language = ui.query('[data-language-select]'); language.value = 'ru'; language.dispatchEvent(new ui.window.Event('change')); await ui.flush();
  assert.equal(ui.query('#profile-country option[value="DE"]').textContent, 'Германия');
  assert.deepEqual(values(ui), before);
  ui.click('#save-profile'); await ui.flush();
  assert.equal(draws, 3);
  assert.equal(ui.snapshot().regionalProfile.name, '123');
  assert.deepEqual(ui.snapshot().regionalProfile.geolocation, { latitude: 0 });
  for (const key of ['languages', 'locale', 'timeZone']) assert.equal(Object.hasOwn(ui.snapshot().regionalProfile, key), false);
  const exported = await ui.control('config.export', { ui: uiPreferences }); assert.equal(exported.ok, true);
  assert.equal(exported.result.schemaVersion, 1);
  const other = optionsPage({ language: null }); t.after(other.close); await other.flush();
  const preview = await other.control('config.preview', { text: JSON.stringify(exported.result), ui: uiPreferences }); assert.equal(preview.ok, true);
  const imported = await other.control('config.import', { previewId: preview.result.id }); assert.equal(imported.ok, true); await other.flush();
  assert.equal(draws, 3);
  assert.deepEqual(other.snapshot().regionalProfile.geolocation, { latitude: 0 });
  for (const name of ['longitude', 'languages', 'locale', 'timeZone']) assert.equal(other.query(`[name="${name}"]`).value, '');
});

test('new country keyboard maps round-trip through v4 while published v1/v2/v3 reject their IDs', async t => {
  const ui = optionsPage({ language: null }); t.after(ui.close); await ui.flush();
  selectCountry(ui, 'FR'); ui.set('longitude', '2.3'); ui.click('#save-profile'); await ui.flush();
  const response = await ui.control('config.export', { ui: uiPreferences }); assert.equal(response.ok, true);
  const file = JSON.parse(JSON.stringify(response.result));
  assert.equal(file.schemaVersion, 4); assert.equal(file.oboroVersion, '0.0.1');
  assert.equal(file.config.profile.keyboardLayout, 'cldr-fr'); assert.equal(file.config.profile.geolocation.longitude, 2.3);
  assert.equal('country' in file.config.profile, false);
  assert.deepEqual(JSON.parse(api.serializeConfiguration(file)), file);
  for (const version of [1, 2, 3]) assert.throws(() => api.decodeConfiguration(JSON.stringify({ ...file, schemaVersion: version })), error => error.code === 'INVALID_CONFIG');
  const other = optionsPage(); t.after(other.close); await other.flush();
  const preview = await other.control('config.preview', { text: JSON.stringify(file), ui: uiPreferences }); assert.equal(preview.ok, true);
  await other.control('config.import', { previewId: preview.result.id }); await other.flush();
  assert.equal(other.snapshot().regionalProfile.keyboardLayout, 'cldr-fr');
  assert.deepEqual(other.snapshot().regionalProfile.geolocation, file.config.profile.geolocation);
  assert.equal(other.query('#profile-country').value, '');
});

test('country selection respects stale editor state and saved values after reload', async t => {
  const ui = optionsPage(); t.after(ui.close); await ui.flush();
  selectCountry(ui, 'US'); const before = values(ui);
  await ui.externalProfile({ ...api.getExampleProfile(), revision: 2 });
  assert.deepEqual(values(ui), before); assert.equal(ui.query('#save-profile').disabled, true);
  selectCountry(ui, 'JP'); assert.equal(ui.query('#save-profile').disabled, true);
  ui.click('#reload-profile'); await ui.flush();
  assert.equal(ui.query('#profile-country').value, '');
  assert.equal(ui.query('#profile-city').value, ''); assert.equal(ui.query('#profile-city').disabled, true);
  assert.equal(ui.query('[name="latitude"]').value, String(api.getExampleProfile().geolocation.latitude));
});

test('additional regional maps reach the page through getLayoutMap with the complete catalogue entries', async () => {
  for (const layout of ['cldr-fr', 'cldr-ar', 'cldr-ja', 'cldr-pt', 'cldr-en-gb']) {
    const page = keyboardPage({ layout });
    await page.run('navigator.keyboard.getLayoutMap().then(map => globalThis.selectedMap = map)');
    assert.equal(page.report.keyboard, 'installed', layout);
    assert.deepEqual(JSON.parse(page.run('JSON.stringify([...selectedMap])')), api.KEYBOARD_LAYOUTS.find(entry => entry.id === layout).entries);
  }
});

test('an Algerian preset exposes its language, locale and time zone to page APIs',()=>{
  const city=api.COUNTRY_PRESETS.find(country=>country.code==='DZ').cities[0];
  const page=runtimePage({locale:city.locale,timeZone:city.timeZone,profileOverrides:{languages:city.languages,language:city.languages[0]}});
  assert.equal(page.run('navigator.language'),'ar-DZ');
  assert.deepEqual(JSON.parse(page.run('JSON.stringify(navigator.languages)')),['ar-DZ','ar']);
  assert.equal(page.run('new Intl.DateTimeFormat().resolvedOptions().locale'),'ar-DZ');
  assert.equal(page.run('new Intl.NumberFormat().resolvedOptions().locale'),'ar-DZ');
  assert.equal(page.run('new Intl.DateTimeFormat().resolvedOptions().timeZone'),'Africa/Algiers');
  assert.equal(page.run("new Date('2026-11-28T18:14:00.000Z').getHours()"),19);
  assert.equal(page.run("new Date('2026-11-28T18:14:00.000Z').getTimezoneOffset()"),-60);
});
