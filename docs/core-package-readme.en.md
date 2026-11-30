# oboro for Chrome — 0.0.1

**English** | [Русский](core-package-readme.md)

The first release of oboro applies regional settings to selected sites: coordinates, browser languages, formatting locale, time zone and keyboard layout map. Only the profile name is required; empty fields use native browser values. The package includes the main dist build, installation guides, a data reference, dependency licenses and an anonymous verification summary. [Release notes](releases/0.0.1.md) are available in Russian.

**Native Chrome Stable/Beta acceptance is still incomplete.** Activation checks Chrome APIs, registrations and reports from reloaded documents. [Acceptance matrix](core-acceptance-matrix.json).

## Install

1. Extract `oboro-0.0.1.zip` and open `chrome://extensions` in Chrome.
2. Enable **Developer mode**, click **Load unpacked** and select the package's **dist** folder.
3. Allow user scripts in the extension details if Chrome shows that setting. Reload the extension after changing it.
4. Open the popup and select **Open settings**. The interface defaults to English; **Language → Русский** selects Russian. Language and light/dark/system theme choices are saved locally.

## Create and apply a profile

1. Enter a profile name and the fields to override, then save. Alternatively, **Fill from country** and **City** prepare an editable offline preset from 242 countries and territories and 1007 cities. Coordinates are generated within the selected city's bundled ranges; **Generate new coordinates** changes only those coordinates. Standard/daylight time follows the named time zone automatically.
2. Use **All sites / Selected sites only** in **Scope**. The mode saves immediately. Selecting All sites requests the required Chrome access to HTTP and HTTPS; denial keeps the previous mode.
3. In selected-sites mode, enter domains and choose HTTP, HTTPS and subdomains beside each row. **Add domain** creates a row; **Save sites** validates the list and requests access. Blank rows are ignored, an empty selection enables no sites, and exclusions take priority.
4. Select **Apply and reload selected pages**, then review the status. A selected cross-site iframe may need its parent page reloaded manually. Save or reload profile edits before applying; in selected-sites mode, save domain edits too.

Only specified latitude and longitude are replaced. Other position values, permissions and native errors are preserved. Leaving languages empty preserves navigator languages and Accept-Language. Locale, time zone and keyboard map are independent. [Catalogue and coverage](country-presets.md).

## WebRTC/UDP protection

In the popup or settings, enable **Block WebRTC UDP outside a proxy**, approve the optional Chrome `privacy` permission, wait for **Blocking is active**, then reload pages. Existing connections may need to be closed and reopened.

Protection is off by default. It applies to all sites in the regular Chrome profile independently of regional-profile sites and the master switch. It may affect voice/video calls. Turning it off releases oboro's browser-setting override; the choice persists locally across restarts. It restricts non-proxied WebRTC UDP without replacing your public IP or disabling all WebRTC. [Details](webrtc-protection.md).

## Configuration backup

**Configuration backup** and **Chrome diagnostics** are visible but disabled in this first release. Their file-transfer and report-import actions are unavailable in the normal interface. Automatic activation checks and WebRTC protection remain active. The separate `oboro-probe-0.0.1.zip` package provides Oboro Check tools. [Scope UI](site-scope-ui.md) · [JSON format reference](configuration-format.md).

## Disable and coverage limits

The master switch removes future regional-profile registrations and network rules. Reload processed pages to restore native APIs. If cleanup is incomplete, use **Disable and retry cleanup**. WebRTC protection has its own switch.

Explicit locale/time-zone arguments and absolute timestamps are preserved. Typing, keyboard events, shortcuts and IME stay native. Missing Temporal and keyboard-map APIs are not added. Workers and unverified contexts have no baseline API overrides. BFCache returns an existing document and may require reloading to resume geolocation watches.

The extension does not change public IP addresses, network routes or website storage. Diagnostics describe observed documents and do not guarantee the absence of all leaks. Settings stay local. Raw Oboro Check reports can contain browser details and should remain private. Packages contain an anonymous verification summary, are unsigned and are not published in the Chrome Web Store. SHA-256 checksums are in `SHA256SUMS.txt`. [Privacy](privacy.md) · [Data reference](../info.md), both in Russian.
