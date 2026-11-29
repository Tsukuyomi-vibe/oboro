import catalog from "./catalog.json";
import { parseProfileDraft } from "../profile/validation";
import type { ProfileDraft } from "../profile/types";

export interface LocalizedName { readonly en: string; readonly ru: string; }
export interface CoordinateBounds {
  readonly latitude: { readonly min: number; readonly max: number; };
  readonly longitude: { readonly min: number; readonly max: number; };
}
export const COORDINATE_PRECISION = 8;
const COORDINATE_SCALE = 10 ** COORDINATE_PRECISION;
export interface CityPreset {
  readonly id: string;
  readonly name: string;
  readonly locale: string;
  readonly languages: readonly string[];
  readonly timeZone: string;
  readonly keyboardLayout: string;
  readonly coordinateBounds: CoordinateBounds;
}
export interface CountryPreset {
  readonly code: string;
  readonly names: LocalizedName;
  readonly cities: readonly CityPreset[];
}
export const COUNTRY_PRESETS: readonly CountryPreset[] = catalog.countries;

function randomIndex(count: number): number {
  // Rejection sampling avoids modulo bias for cities and numeric intervals.
  // Randomness is local and consumed only on an explicit generation action.
  if (!Number.isSafeInteger(count) || count < 1 || count > 0x1_0000_0000) throw new Error("Некорректный диапазон координат.");
  const limit = 0x1_0000_0000 - 0x1_0000_0000 % count;
  const bytes = new Uint32Array(1);
  do { crypto.getRandomValues(bytes); } while (bytes[0]! >= limit);
  return bytes[0]! % count;
}

export function generateCoordinates(bounds: CoordinateBounds): { latitude: number; longitude: number } {
  const coordinate = (range: { readonly min: number; readonly max: number }, limit: number): number => {
    if (!Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min >= range.max || range.min < -limit || range.max > limit) {
      throw new Error("Некорректный диапазон координат.");
    }
    const minimum = Math.round(range.min * COORDINATE_SCALE), maximum = Math.round(range.max * COORDINATE_SCALE);
    if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || minimum >= maximum) throw new Error("Некорректный диапазон координат.");
    return (minimum + randomIndex(maximum - minimum + 1)) / COORDINATE_SCALE;
  };
  return { latitude: coordinate(bounds.latitude, 90), longitude: coordinate(bounds.longitude, 180) };
}

export function countryProfile(code: string, name: string, language: "en" | "ru", cityId?: string): { draft: ProfileDraft; city: CityPreset } {
  const country = COUNTRY_PRESETS.find(country => country.code === code);
  if (!country) throw new Error("Неизвестная страна.");
  const city = cityId === undefined ? country.cities[randomIndex(country.cities.length)]! : country.cities.find(city => city.id === cityId);
  if (!city) throw new Error("Выбранный город не относится к этой стране.");
  const point = generateCoordinates(city.coordinateBounds);
  const draft = parseProfileDraft({
    name: name.trim() ? name : `${country.names[language]} — ${city.name}`.slice(0, 80),
    geolocation: point, languages: city.languages, locale: city.locale,
    timeZone: city.timeZone, keyboardLayout: city.keyboardLayout
  });
  return { draft, city };
}
