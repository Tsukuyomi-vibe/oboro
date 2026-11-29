# WebRTC/UDP protection

oboro can ask Chrome to block WebRTC UDP that does not use a proxy. This is a native browser setting, independent of the regional profile and its selected sites. It is off by default. It does not replace your public IP, configure a proxy, disable all WebRTC, or block UDP in other applications.

## Enable or disable

1. Update the files in the existing installation folder and reload oboro on `chrome://extensions`.
2. Open the popup or settings and enable **Block WebRTC UDP outside a proxy** under **WebRTC/UDP protection**.
3. Approve Chrome's optional privacy permission when requested.
4. Wait for **Blocking is active**, then reload open pages. Existing connections may need to be closed and reopened.

The setting applies to all sites in the regular Chrome profile. It is independent of the master switch, site permissions, and Allow User Scripts. It may affect voice/video calls. Incognito can have a separate policy; this control reads and changes only the regular scope.

Turning the switch off clears only oboro's override. Chrome then uses the remaining browser, extension or policy settings. Disabling/uninstalling the extension also releases its browser-setting override. A captured previous value is never written back over another controller. The requested choice is saved locally and reconciled after the worker restarts or the extension updates.

## Status and permissions

The extension requests `privacy` only from an explicit enable/retry gesture. It reads the effective policy and ownership before declaring success. A denied/revoked permission, unavailable API, failed write, another controlling extension or enterprise policy is displayed explicitly. The optional permission does not expand the selected regional-profile sites or grant access to website data.

The native setting is `chrome.privacy.network.webRTCIPHandlingPolicy`, with value `disable_non_proxied_udp` and scope `regular`. This restricts transport selection rather than rewriting JavaScript ICE candidates or a diagnostic site's HTML. Proxied UDP or other allowed transports can still work. A third-party checker can still classify results differently; a green badge is not a verified security guarantee.

## JSON backup

When enabled, export uses **schemaVersion 5** and includes:

```json
"webRtc": { "blockNonProxiedUdp": true }
```

This property belongs inside `config`, alongside `profile`, `sitePolicy` and `ui`. `oboroVersion` remains the exporter version. Schemas 1–4 remain readable; their missing WebRTC field means oboro's rule is off. When protection is off, exports retain schema 1 or 4 depending on the keyboard map. A standalone legacy profile import preserves this independent preference.

Import previews the global change. It never grants permission. If permission already exists, the requested native rule is reconciled after import; otherwise **Allow and enable** is shown. Regional-profile application remains a separate action. Failed/interrupted imports restore the previous stored WebRTC choice along with the other saved settings.

## По-русски

В popup и настройках появился раздел **«Защита WebRTC/UDP»**. Включите **«Блокировать UDP WebRTC вне прокси»**, подтвердите разрешение Chrome и дождитесь **«Блокировка активна»**. Затем перезагрузите страницы. Настройка действует на весь обычный профиль Chrome, независимо от общего выключателя и списка сайтов oboro; она может повлиять на звонки. Это ограничение UDP вне прокси, а не полное отключение WebRTC или подмена IP.

При выключении снимается только правило oboro. Выбор сохраняется после перезапуска и в JSON v5. Старые полные конфиги импортируются с выключенной защитой; отдельный старый файл профиля сохраняет текущий выбор. На другом ПК разрешение нужно выдать отдельно. Если настройкой управляет другое расширение или политика, oboro показывает ограничение и не объявляет успешную блокировку.

References: [Chrome privacy API](https://developer.chrome.com/docs/extensions/reference/api/privacy), [ChromeSetting scopes and precedence](https://developer.chrome.com/docs/extensions/reference/api/types#scope-and-lifecycle), [optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions).
