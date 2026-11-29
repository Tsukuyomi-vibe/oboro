# Site scope controls

The **Scope** panel starts with **All sites / Selected sites only** buttons. A button saves its mode immediately; regional-profile application still uses **Apply and reload selected pages**. Selecting All sites requests Chrome access for both HTTP and HTTPS in that click when it is missing. Denial keeps the previous mode. Saved domain rows and existing exclusions are retained when switching modes.

Selected-sites mode displays editable domain rows. Each row has a domain input, HTTP, HTTPS and Include subdomains checkboxes, and a remove button. **Add domain** appends a blank row and focuses its input. HTTPS is selected initially. **Save sites** validates every filled row, requests the corresponding Chrome access in that user gesture, and saves the list. Blank rows are ignored; invalid or duplicate rules prevent the whole save. Denied access does not erase the domain list and is reported explicitly. Removing rows does not revoke Chrome permissions. Previously saved exclusions remain visible in a collapsed list and can be removed separately.

Unsaved domain changes block applying selected-sites mode. In all-sites mode, those retained edits are hidden and do not block applying the saved all-sites policy. A change in another options window preserves an existing draft and requires **Load saved sites** before it can overwrite a newer list. The underlying SitePolicy and JSON schemas are unchanged.

The **Configuration backup** and **Chrome diagnostics** panels remain visible but are currently disabled. They have `inert`, `aria-disabled`, a disabled fieldset, and a black overlay with 30% alpha. Their action handlers are not mounted. Normal profile application, automatic API checks, language/theme restoration and WebRTC protection remain active. Retained configuration-transfer components are covered separately by tests with an explicit fixture-only opt-in; that opt-in is not part of the product UI.

## По-русски

Вверху **«Области действия»** расположены кнопки **«Все сайты / Только выбранные сайты»**. Режим сохраняется сразу. При выборе всех сайтов Chrome запрашивает доступ к HTTP и HTTPS; отказ сохраняет прежний режим. Региональный профиль затем применяется отдельной кнопкой.

В режиме выбранных сайтов используйте строки доменов с флажками HTTP, HTTPS и поддоменов. **«Добавить домен»** создаёт новую строку; **«Сохранить сайты»** сохраняет весь список и запрашивает доступ. Пустые строки пропускаются. Ошибки и повторы не допускают частичной записи. Несохранённый список сохраняется при переключении режимов. Существующие исключения остаются в свёрнутом списке; удаление правила не отзывает разрешения Chrome.

Блоки **«Резервная копия конфигурации»** и **«Диагностика Chrome»** видны, но отключены для мыши и клавиатуры и затемнены чёрным слоем с альфа-каналом 30%. Автоматические проверки при применении профиля и отдельная защита WebRTC продолжают работать.
