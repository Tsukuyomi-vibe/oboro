# oboro for Chrome — 0.0.1

**English** | [Русский](core-package-readme.md)

WebRTC/UDP protection is available in the popup and settings. Enable **Block WebRTC UDP outside a proxy**, approve the optional privacy permission, wait for **Blocking is active**, then reload pages. It applies to all sites in the regular Chrome profile independently of the master switch and may affect calls. [Details](webrtc-protection.md).

Oboro applies a regional profile to selected sites. The package includes the main dist build, English and Russian installation guides, a data reference, bundled dependency licenses and an anonymous verification summary.

**Native Chrome Stable/Beta acceptance is still incomplete.** Chrome APIs, registrations and document acknowledgements are checked during activation. Oboro Check reports are optional diagnostics. See the [acceptance matrix](core-acceptance-matrix.json).

## Install or update

1. Extract oboro-0.0.1.zip and open chrome://extensions in Chrome.
2. Enable Developer mode, click Load unpacked and select the **dist** folder from the extracted package.
3. To update an existing unpacked installation, replace files in its current dist folder, click reload on its extension card and reopen settings. Keep the same installation path to retain its identity and settings.
4. Allow user scripts in extension details if Chrome shows that setting. Reload the extension after changing it.
5. Open the popup and select **Open settings**. The interface defaults to English. **Language → Русский** switches it to Russian and saves the choice. Language and theme controls are at the top of settings and the bottom of the popup. The interface language is independent of the regional profile.
6. Choose **Fill from country**, then optionally choose a **City**, to prepare an editable offline preset, or enter a profile name and the overrides you need, then save. Latitude and longitude are generated independently within the selected city's bundled numeric ranges. Generate new coordinates repeats the generation without changing other fields. Standard/daylight time is automatic for its named time zone and date. Only the name is required; empty fields keep the current browser's values. Zero is an explicit coordinate value. Only latitude and longitude can be changed in geolocation. Select sites and grant access. An empty selection enables nothing; exclusions take priority.
7. For all-sites mode, click **Allow access to all sites** and approve the Chrome prompt. The separate **oboro-probe-0.0.1.zip** package is available for optional diagnostics.
8. Select **Apply and reload selected pages**. An existing selected cross-site iframe may need its parent page reloaded manually.

After updating, reload previously processed pages to remove old wrappers and diagnostic objects. The page-facing report does not publish your permission list, profile name, shared activation identifier or internal revisions. See [privacy](privacy.md) and the [data reference](../info.md), both in Russian.

## Configuration backup

Configuration backup and Chrome diagnostics are currently disabled and covered by a 30% black overlay. Profile application and WebRTC protection remain active. Scope now uses **All sites / Selected sites only** buttons and domain rows with HTTP, HTTPS and subdomain checkboxes. **Add domain** creates a row; **Save sites** saves the list and requests Chrome access. [Scope UI](site-scope-ui.md) · [retained JSON format](configuration-format.md).

## Disable and coverage limits

The master switch removes future script registrations and network rules. Reload previously processed documents to restore native APIs. If cleanup is incomplete, use **Disable and retry cleanup**.

Date, Intl and supported existing Temporal.Now use the profile time zone when one is set. Locale and time zone are independent; empty fields retain the receiving browser's defaults. Explicit zones and absolute timestamps are preserved. Ambiguous date strings such as 01/02/2024 return Invalid Date/NaN when the time module is enabled. Missing Temporal is not created. Keyboard-map overrides retain native typing, events, shortcuts and IME behavior. Geolocation needs a native position and permission; only specified latitude/longitude are replaced. Accuracy, altitude, altitude accuracy, speed, heading, timestamp and native errors are preserved.

IP addresses, network routes, website storage and site workers are not changed. Opaque or unverified contexts are skipped. BFCache returns an existing profile revision and may require reloading to resume geolocation watches. Document diagnostics do not prove the absence of every leak or make the extension undetectable.

Settings are stored locally. Raw Oboro Check reports may contain real browser details; keep them private. Generated packages contain an anonymous verification summary rather than raw console logs. The packages are unsigned and unpublished. [Release notes](releases/0.0.1.md) are available in Russian.
