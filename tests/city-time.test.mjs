import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runtimePage } from "./helpers/runtime-page.mjs";

const catalog = JSON.parse(await readFile(new URL("../src/countries/catalog.json", import.meta.url), "utf8"));

test("new major cities preserve different within-country time zones, half-hour offsets and no-DST regions", () => {
  for (const [code, name, zone, january, july] of [
    ["US", "Phoenix", "America/Phoenix", 420, 420],
    ["US", "Honolulu", "Pacific/Honolulu", 600, 600],
    ["US", "Anchorage", "America/Anchorage", 540, 480],
    ["CA", "Vancouver", "America/Vancouver", 480, 420],
    ["CA", null, "America/St_Johns", 210, 150],
    ["CA", "Halifax", "America/Halifax", 240, 180],
    ["CN", "Beijing", "Asia/Shanghai", -480, -480],
    ["NL", "The Hague", "Europe/Amsterdam", -60, -120]
  ]) {
    const city = catalog.countries.find(country => country.code === code).cities.find(city => name ? city.name === name : city.timeZone === zone);
    assert.ok(city, `${code}/${name ?? zone}`); assert.equal(city.timeZone, zone);
    const page = cityPage(code, city.id);
    assert.equal(page.observe("2024-01-15T12:00:00Z").offset, january, city.name);
    assert.equal(page.observe("2024-07-15T12:00:00Z").offset, july, city.name);
  }
});
function cityPage(countryCode, cityId) {
  const country = catalog.countries.find(country => country.code === countryCode);
  const city = country.cities.find(city => city.id === cityId);
  assert.ok(city, `${countryCode}/${cityId}`);
  const page = runtimePage({ locale: city.locale, timeZone: city.timeZone,
    profileOverrides: { language: city.languages[0], languages: city.languages } });
  assert.equal(page.report.time, "installed");
  assert.equal(page.report.timeCompatibility.status, "passed");
  page.run(`globalThis.cityDate = new Date(0); globalThis.cityFormatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });`);
  return { ...page, city, observe(iso) {
    return JSON.parse(page.run(`cityDate.setTime(Date.parse(${JSON.stringify(iso)})); JSON.stringify({
      instant: cityDate.getTime(), offset: cityDate.getTimezoneOffset(), hour: cityDate.getHours(), minute: cityDate.getMinutes(), formatted: cityFormatter.format(cityDate)
    })`));
  } };
}

test("selected city time zones use date-specific winter/summer offsets in both hemispheres, including half-hour zones and no-DST cities", () => {
  for (const [country, cityId, january, july, januaryTime, julyTime] of [
    ["US", "5128581", 300, 240, "07:00", "08:00"],
    ["US", "5368361", 480, 420, "04:00", "05:00"],
    ["US", "4887398", 360, 300, "06:00", "07:00"],
    ["DE", "2950159", -60, -120, "13:00", "14:00"],
    ["AU", "2158177", -660, -600, "23:00", "22:00"],
    ["AU", "2078025", -630, -570, "22:30", "21:30"],
    ["AU", "2174003", -600, -600, "22:00", "22:00"],
    ["JP", "1850147", -540, -540, "21:00", "21:00"]
  ]) {
    const page = cityPage(country, cityId);
    for (const [iso, offset, formatted] of [["2024-01-15T12:00:00Z", january, januaryTime], ["2024-07-15T12:00:00Z", july, julyTime]]) {
      const observed = page.observe(iso);
      assert.equal(observed.offset, offset, `${page.city.name}/${iso}`);
      assert.equal(observed.formatted, formatted, page.city.name);
      assert.equal(observed.instant, Date.parse(iso));
      assert.equal(`${String(observed.hour).padStart(2, "0")}:${String(observed.minute).padStart(2, "0")}`, formatted);
    }
  }
});

test("existing Date and Intl objects follow exact DST transition instants without reapplying the profile", () => {
  for (const [country, cityId, cases] of [
    ["US", "5128581", [
      ["2024-03-10T06:59:59Z", 300, "01:59"], ["2024-03-10T07:00:00Z", 240, "03:00"],
      ["2024-11-03T05:59:59Z", 240, "01:59"], ["2024-11-03T06:00:00Z", 300, "01:00"]
    ]],
    ["DE", "2950159", [
      ["2024-03-31T00:59:59Z", -60, "01:59"], ["2024-03-31T01:00:00Z", -120, "03:00"],
      ["2024-10-27T00:59:59Z", -120, "02:59"], ["2024-10-27T01:00:00Z", -60, "02:00"]
    ]],
    ["AU", "2158177", [
      ["2024-04-06T15:59:59Z", -660, "02:59"], ["2024-04-06T16:00:00Z", -600, "02:00"],
      ["2024-10-05T15:59:59Z", -600, "01:59"], ["2024-10-05T16:00:00Z", -660, "03:00"]
    ]]
  ]) {
    const page = cityPage(country, cityId);
    for (const [iso, offset, formatted] of cases) {
      const observed = page.observe(iso);
      assert.equal(observed.offset, offset, `${page.city.name}/${iso}`);
      assert.equal(observed.formatted, formatted);
      assert.equal(observed.instant, Date.parse(iso));
    }
  }
});
