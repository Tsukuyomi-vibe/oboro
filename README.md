# oboro

**English** | [Русский](README.ru.md)

A Chrome Manifest V3 extension that applies a regional profile to sites you select. Configure browser languages, geolocation, formatting locale, time zone and keyboard layout map in one place.

Version: **0.0.1 — first release**. The interface defaults to English; Russian remains available. Both language and theme choices are saved locally. See the [release notes](docs/releases/0.0.1.md) in Russian.

**Native Chrome Stable/Beta acceptance is still incomplete.** Before activation, oboro checks Chrome APIs and registrations and waits for reports from reloaded documents. Oboro Check reports are optional diagnostics.

## Features

| Setting | Effect |
| --- | --- |
| Preferred languages | `navigator.language`, `navigator.languages` and the `Accept-Language` request header |
| Geolocation | Independently override latitude and longitude; other geolocation values stay native |
| Formatting locale | Default locale for supported `Intl` constructors and locale-sensitive number, date and string methods |
| Time zone | Default zone for Date/Intl and supported existing Temporal.Now methods; local date construction, parsing, getters and setters |
| Keyboard map | Native map or one of 73 fixed regional maps through the available `Keyboard.getLayoutMap()` API |
| Country and city presets | Offline regional settings for 242 countries and territories and 1007 cities, with generated coordinates |
| Site scope | Explicit site selection or all sites with granted access, with exclusions and optional subdomains |
| Configuration backup | JSON format and import/export components are implemented; the UI panel is disabled in this release |
| WebRTC/UDP protection | Optional native Chrome policy blocking non-proxied WebRTC UDP for the whole regular profile; independent of regional-profile sites |

Explicit locale/time-zone arguments and absolute timestamps retain their behavior. Typing, keyboard events, shortcuts and IME retain their system behavior. The [full data reference](info.md) lists individual fields, APIs and limitations in Russian.

## Build and install

Requirements:

- Node.js 22.22.2+ within 22.x, 24.15.0+ within 24.x, or 26+, with npm.
- Chrome 120+ as the manifest minimum. Actual API availability and early execution require compatibility checks.

From the project root:

```powershell
npm ci
npm run check
```

This checks types, builds both extensions and runs the automated tests.

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the generated **dist** folder.
3. Open oboro from the extensions menu, then select **Open settings**.
4. Allow user scripts in the extension details if Chrome shows that setting. Reload the extension after changing it.
5. Grant access to the target sites before applying a profile.

## Use a profile

1. Enter a profile name, choose the fields to override, then **Save profile**. **Only the name is required.** Empty fields use the current browser's values on each PC. Zero remains an explicit coordinate value. **Use Berlin example** fills a complete example without saving it.
2. Use **All sites / Selected sites only** at the top of **Scope**. The mode saves immediately. All sites requests Chrome access to both HTTP and HTTPS when needed; denial keeps the previous mode.
3. For selected sites, enter a domain and choose HTTP, HTTPS and subdomains beside it. Use **Add domain** for more rows, then **Save sites** and approve Chrome access. Blank rows are ignored. Existing exclusions remain available in a collapsed list.
4. Click **Apply and reload selected pages**. Selected top-level pages reload; an existing cross-site iframe may require reloading its parent page manually.
5. Review status and document coverage. Missing permissions, unsupported APIs or incomplete checks are reported explicitly.

Selecting a site and granting Chrome access are separate actions. In the default selected-sites mode, granting access alone does not select a site. All-sites mode also selects future access grants, except exclusions.

Unsaved profile edits block applying from that settings page. In selected-sites mode, save domain edits before applying too. Switching to all-sites mode keeps those domain edits as a draft and uses the saved all-sites policy. Saving a changed profile requires applying it again. Conflicts or unconfirmed writes keep your draft and require loading the saved state again.

For example, a profile named `123` with only latitude set changes only latitude. Longitude and other geolocation values come from the browser's native position, so partial geolocation still needs native permission and a successful position result. Leaving languages empty preserves both navigator languages and Accept-Language; locale, time zone and keyboard map are independent.

To restore native APIs, turn off the master switch and reload previously processed pages. The switch removes future regional-profile registrations and network rules; existing documents keep their wrappers until reload. WebRTC protection has its own independent switch.

## Country and city presets

**Fill from country** and **City** prepare an editable profile offline. Choose a country, then pick a city or keep the randomly selected one. The catalogue contains **242 countries and territories and 1007 cities**.

Latitude and longitude are generated independently within the selected city's bundled numeric ranges, to eight decimal places. Its time zone, languages, formatting locale and keyboard map come from bundled data. **Generate new coordinates** changes only the coordinates. Standard/daylight time follows the named time zone and date automatically. Review the fields, save the profile and apply it. [Catalogue and coverage](docs/country-presets.md).

## WebRTC/UDP protection

In the popup or settings, enable **Block WebRTC UDP outside a proxy**, approve the optional Chrome `privacy` permission and wait for **Blocking is active**, then reload pages. Existing connections may need to be closed and reopened.

This control is off by default, applies to all sites in the regular Chrome profile and is independent of regional-profile sites and the master switch. It may affect voice/video calls. Turning it off releases oboro's browser-setting override; the choice is saved locally across restarts. It restricts non-proxied WebRTC UDP rather than disabling all WebRTC or changing your public IP. [Details and scope](docs/webrtc-protection.md).

## Configuration backup

The **Configuration backup** and **Chrome diagnostics** panels are visible but disabled in this first release, so their file-transfer and report-import actions are unavailable in the normal interface. Automatic checks during profile application still run. The JSON format and transfer components are documented in the [configuration contract](docs/configuration-format.md); see also the [scope UI](docs/site-scope-ui.md) and the separate [Oboro Check package](docs/probe-package-readme.en.md).

## Interface language and theme

Use **Language → English / Русский** at the bottom of the popup or the top of settings and diagnostics. Changes apply immediately and persist across reopening. Open pages of the same extension synchronize the choice without discarding form edits.

The interface language is independent of the languages and locale in the regional profile. Main and diagnostic extensions have separate local preferences.

Choose **System**, **Light** or **Dark** for the theme. An explicit choice takes priority over the operating-system theme and is saved locally.

The popup, settings and Oboro Check use a muted wine palette, responsive layouts and visible keyboard focus.

## Compatibility and limits

- The extension does not change your IP address, network route or website storage.
- Site Dedicated, Shared and Service Workers have no baseline API overrides.
- Opaque or unverified about:blank/srcdoc/blob contexts are skipped.
- BFCache restores an existing document; it does not apply a new profile revision. A reload may be needed to resume geolocation watches or remove old wrappers.
- Ambiguous date strings such as `01/02/2024` return `NaN` / Invalid Date. Supported ISO forms and explicit offsets follow the documented parsing policy.
- Missing Temporal, structuredClone and keyboard APIs are not added. Unsupported time behavior is rolled back; a failed self-check does not count as full time coverage.
- Document diagnostics cover observed contexts. They do not prove the absence of every leak or make the extension undetectable.

API overrides follow the document's scope. Request headers follow the destination's scope; Chrome may also require access to the initiator.

## Permissions and privacy

| Permission | Purpose |
| --- | --- |
| `storage` | Local profile, site policy, activation and diagnostics |
| `activeTab` | Identify the current site when opening the popup |
| `userScripts` | Early MAIN-world installation |
| `scripting` | Isolated diagnostic bridge |
| `declarativeNetRequestWithHostAccess` | Set Accept-Language where access is granted |
| `webNavigation` | Observe documents, frames and navigation |
| Optional `privacy` | Apply the WebRTC UDP policy after an explicit enable action |
| Optional HTTP/HTTPS host access | Request a specific site's access after a user action |

The main extension has no analytics or external data-collection endpoint. Profiles and preferences are stored locally. Page-facing diagnostics do not publish your site permission list, profile name, shared activation identifier or internal revision numbers. See [privacy details](docs/privacy.md) in Russian.

Oboro Check reports can contain real browser language, time zone, version and request times. Keep those exports private. The package process keeps only an anonymous verification summary and does not save raw console logs.

## Development

| Command | Purpose |
| --- | --- |
| `npm run build` | Typecheck and build the main extension into dist |
| `npm run build:probe` | Typecheck and build the diagnostic extension into dist-probe |
| `npm test` | Run VM, DOM, backend and loopback HTTP tests |
| `npm run check` | Typecheck, build both extensions, check their assets/permissions and run tests |
| `npm run fixture` | Start the local compatibility fixture; stop with Ctrl+C |
| `npm run package:core` | Run all checks, audit packages and create ZIPs with SHA-256 checksums |

Generated packages are placed in `artifacts/release/`. They are unsigned and unpublished. Runtime dependency versions are pinned in package-lock.json; bundled licenses are included in `dist/third-party/`.

Normal builds use the bundled icons in `src/assets/icons`. To regenerate them from a local `oboro.ico`, run `node scripts/prepare-brand-icons.mjs` before building. Local brand reference files are excluded from Git.

The [.gitignore](.gitignore) excludes dependencies, builds, archives, logs, browser profiles, diagnostic exports and local credentials. The Berlin profile in examples is synthetic. Ignore rules do not remove files that are already tracked; inspect staged changes before publishing.

## Documentation

- [Russian README](README.ru.md)
- [Main package installation guide](docs/core-package-readme.en.md)
- [Diagnostic package guide](docs/probe-package-readme.en.md)
- [Country and city catalogue](docs/country-presets.md), [WebRTC protection](docs/webrtc-protection.md), [site scope](docs/site-scope-ui.md)
- [Configuration format and JSON schemas](docs/configuration-format.md)
- [Full data reference](info.md), [privacy](docs/privacy.md), [release notes](docs/releases/0.0.1.md) — Russian
- [Native acceptance matrix](docs/core-acceptance-matrix.json) and [implementation status](docs/i21-i23-validation-status.json)
