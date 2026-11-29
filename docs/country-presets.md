# Offline country presets

The profile editor's **Fill from country** and **City** dropdowns contain 242 countries and populated territories, with 1007 cities. Most countries retain up to three of the largest distinct populated places in the pinned GeoNames snapshot. China, the United States, Canada and the Netherlands have expanded major-city lists selected by source population, without a three-city cap. Microstates and small territories use their largest available settlements. All city and coordinate selection runs locally in the extension.

## Expanded major-city lists

Only these four countries were expanded. All 238 other country records and all pre-existing city records were retained unchanged. Population thresholds apply to the field in the pinned source, rather than a live census lookup.

| Country | Minimum source population | Cities in the catalogue |
| --- | ---: | ---: |
| China | 1,000,000 | 179 |
| United States | 250,000 | 85 |
| Canada | 100,000 | 65 |
| Netherlands | 100,000 | 25 |

Examples include Beijing, Guangzhou and Shenzhen; Houston, San Francisco, Seattle, Honolulu and Anchorage; Ottawa, Vancouver, Québec, Halifax and Sherbrooke; and The Hague, Eindhoven, Groningen, Haarlem and Maastricht. Nearby independent cities remain separate in these expanded lists. The five New York boroughs and Etobicoke are explicitly excluded as subcity duplicates. The Hague is explicitly accepted despite its PPLG feature code. New Quebec-province entries use French-Canadian language, locale and keyboard settings. Each entry keeps its own source time zone and verified coordinate intervals.

Xiamen, El Paso and Saanich could not be certified against the supplied country polygons near their recorded centres and are omitted. Their IDs and reasons are recorded under unavailableExpandedCities in src/countries/sources.json. The ordinary country-level coverage exceptions below remain unchanged. The preparation script retains the selection policy in that same manifest for reproducibility.

Choosing a country selects a city uniformly, then independently generates latitude and longitude inside that city's numeric intervals using local crypto.getRandomValues. The City dropdown shows the chosen city and contains only that country's entries. Choosing a specific city regenerates coordinates inside its intervals; Random city chooses the city again. Generate new coordinates repeats only coordinate generation and preserves other manual edits. A custom name is retained; an empty or still automatically generated name receives country and city names. Country/city selection fills the regional fields, which remain editable. Saving, language/theme changes, runtime calls and JSON import reuse chosen values without further random draws. Clearing the country disables the city shortcut without clearing profile values. Loading or saving a profile resets the shortcuts because saved values can contain arbitrary edits.

The dropdown fills a draft. Save the profile and apply it using the existing controls. The catalogue is bundled into the options page. Its preparation script is a maintainer tool. Normal builds, tests and installed country selection use checked-in files and perform no catalogue downloads.

## Seasonal time

Each city supplies a named IANA time zone, not a fixed UTC offset. The existing Date/Intl time runtime calculates the offset for each requested date using the local Chrome Intl/ICU rules through the bundled Temporal calendar component. It already handles standard/daylight time, skipped and repeated local hours, southern-hemisphere seasons and half-hour offsets. No seasonal switch, current-season marker or fixed offset is stored in a profile or JSON. Places without DST retain their normal offset. A manual edit of the named time zone uses the same mechanism. No timezone service is called over the network.

Regression checks connect the selected catalogue cities to page Date and Intl APIs: New York, Los Angeles, Chicago, Berlin, Melbourne, Adelaide, Brisbane and Tokyo. Winter/summer and exact transition instants reuse the same Date and Intl objects without reapplying a profile. Existing calendar/construction/setter tests cover ambiguous and nonexistent wall-clock times. [Temporal time-zone model](https://tc39.es/proposal-temporal/docs/timezone.html).

## Coordinates and coverage

GeoNames supplies populated-place IDs, population, country, centre coordinates and city time-zone IDs. Candidates are ordered by population. The preparation tool starts from safe seed positions near the city centre and grows an axis-aligned rectangle. Every corner must be inside one source country polygon and one Natural Earth urban polygon, and no polygon boundary may enter or touch the rectangle. Checking edges also rejects concave gaps and holes wholly inside the box. Every corner stays within 500 m of the recorded city centre. For settlements absent from the generalized urban layer, the entire rectangle stays within 8 m of its centre and inside the country. The catalogue contains 1007 nondegenerate rectangles; every city currently has over 80 million possible coordinate pairs. Independent winding-number and orientation-based regression checks certify the entire rectangles against frozen source polygons. Generalized geographic data has finite precision and can need correction in future catalogue revisions.

Countries with more than one time zone use each chosen city's named IANA zone. The preset's language and keyboard are explicit desktop choices. A multilingual country can have city-specific variants. Canada includes French settings for Montréal, and Belgium includes French settings for Brussels. The form supports alternative choices through manual edits. Latin-alphabet languages commonly using a US physical map share that map. The CLDR Windows Japanese and Chinese entries represent their documented base maps, with native IME behavior retained.

The source cannot provide verified selectable entries for AQ, AS, BV, CC, HM, IO, SJ or UM. AQ, BV, HM, IO and UM have no qualifying populated settlement in this snapshot. For AS, CC and SJ, the supplied simplified country boundary does not contain a candidate centre. Those territories are recorded in `src/countries/sources.json` with their reasons and omitted from the dropdown. Historical country codes AN and CS are excluded. Every selectable city has nonzero latitude and longitude intervals.

## Numeric generation

Catalogue revision 2 stores coordinateBounds.latitude.min/max and coordinateBounds.longitude.min/max for every city, plus coordinatePrecision: 8. It contains no predefined point array. Bounds are rounded inwards during preparation. Runtime converts the interval endpoints into integer units of 0.00000001 degrees and draws each integer uniformly, including both endpoints. Rejection sampling avoids modulo bias; negative coordinates follow the same rule. Precision is a numeric representation, not a claim about measurement accuracy.

Each explicit country/city selection or Generate new coordinates action performs fresh random draws. Finite precision means an accidental repeated pair remains mathematically possible; the extension does not claim permanent uniqueness. Already saved profiles are not regenerated by applying, restarting, exporting or importing. The generated numeric pair is exported in the existing profile format; catalogue ranges and generator state are not added to user configs.

## Configuration compatibility

The country selector is an editor shortcut. Full JSON contains the resulting editable profile values. A profile with only latitude set exports only that coordinate override and uses native receiving-browser values for omitted settings.

When WebRTC protection is off, exports using `native`, `us-qwerty`, `de-qwertz` or `ru-jcuken` retain portable schema v1. The 70 additional `cldr-*` keyboard IDs use schema v4, the next unused portable number after historical v2/v3. V4 adds those IDs to the supported keyboard enum. Enabled WebRTC protection uses v5. Readers for v1–v5 and their source schemas remain available. Unknown keyboard IDs and future schemas above v5 are rejected before writes. Earlier oboro builds require updating to import newer schemas. The exporter records its actual manifest version. The internal stored profile keeps its independent schema 3. City selection adds no new JSON fields: only resulting editable profile values are exported.

## Reproducible offline preparation

The input directory contains these files, with filenames exactly as listed. `src/countries/sources.json` records their SHA-256 hashes. Downloading these public datasets is a maintainer preparation step. The script reads the supplied local files and writes the catalogue, keyboard maps, source manifest and geographic test witnesses. Normal packaging consumes those outputs.

| Local input | Upstream source | Use |
| --- | --- | --- |
| `cities` | https://download.geonames.org/export/dump/cities500.zip | Populated places, population and time zones |
| `countries` | https://download.geonames.org/export/dump/countryInfo.txt | Country codes and language metadata |
| `borders` | https://download.geonames.org/export/dump/shapes_simplified_low.json.zip | Country-boundary checks |
| `urban` | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_urban_areas.geojson | Urban-area checks |
| `keyboards` | https://unicode.org/Public/cldr/41/keyboards.zip | Unmodified Windows PC maps |

```text
node scripts/prepare-country-catalog.mjs <local-input-directory>
```

Keep the input hashes pinned when reproducing a catalogue. Review changes to every country's coverage, geographic witnesses, desktop locale and layout choice when updating sources. Existing layout IDs retain their meaning. A change to a published portable enum requires a new schema reader. `schemas/oboro-config.v4.schema.json` records the current additional keyboard IDs.

GeoNames data uses CC BY 4.0, Natural Earth is public domain, and CLDR uses the Unicode licence. Source notices and the Unicode licence are bundled under `dist/third-party`. See [GeoNames](https://www.geonames.org/export/), [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/) and [Unicode CLDR](https://cldr.unicode.org/).
