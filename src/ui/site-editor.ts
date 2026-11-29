import { setText, setPlainText } from "./i18n";
import { loadSitePolicy, saveSitePolicy } from "../control/client";
import { emptySitePolicy, MAX_SITE_RULES, normalizeSiteRule, policyToDraft, ruleOrigins, type SitePolicy, type SiteRule } from "../sites/policy";
import { SITE_DRAFT_EVENT } from "./profile-events";

const ALL_ORIGINS = ["http://*/*", "https://*/*"];
interface DomainRow {
  element: HTMLDivElement; host: HTMLInputElement; http: HTMLInputElement; https: HTMLInputElement;
  subdomains: HTMLInputElement; remove: HTMLButtonElement; error: HTMLSpanElement;
}

export function mountSites(): void {
  const form = document.querySelector<HTMLFormElement>("#site-form");
  const list = document.getElementById("site-rows");
  const editor = document.getElementById("site-editor");
  const feedback = document.getElementById("site-feedback");
  const summary = document.getElementById("site-mode");
  const draftState = document.getElementById("site-draft-state");
  const add = document.querySelector<HTMLButtonElement>("#add-site-row");
  const save = document.querySelector<HTMLButtonElement>("#save-sites");
  const reload = document.querySelector<HTMLButtonElement>("#reload-sites");
  const all = document.querySelector<HTMLButtonElement>("#site-mode-all");
  const selected = document.querySelector<HTMLButtonElement>("#site-mode-selected");
  const exclusions = document.getElementById("site-exclusions");
  const excludedList = document.getElementById("site-exclusion-list");
  if (!form || !list || !editor || !feedback || !summary || !draftState || !add || !save || !reload || !all || !selected || !exclusions || !excludedList) return;

  let policy: SitePolicy = emptySitePolicy();
  let loaded = false; let busy = false; let missingAccess = false; let allGranted = false;
  let revision = 0; let baseline = "[]"; let sequence = 0; let rowId = 0;
  let rows: DomainRow[] = [];
  const show = (message: string): void => setText(feedback, message);
  const rawRules = () => rows.filter((row) => row.host.value.trim()).map((row) => ({ host: row.host.value.trim(),
    schemes: [row.http.checked ? "http" : null, row.https.checked ? "https" : null].filter(Boolean), includeSubdomains: row.subdomains.checked }));
  const dirty = (): boolean => JSON.stringify(rawRules()) !== baseline;
  const update = (): void => {
    const changed = dirty(); const conflict = loaded && changed && revision !== policy.policyRevision;
    for (const button of [all, selected, add, save, reload]) button.disabled = !loaded || busy;
    all.setAttribute("aria-pressed", String(policy.mode === "all_granted_sites"));
    selected.setAttribute("aria-pressed", String(policy.mode === "selected_sites"));
    editor.hidden = policy.mode === "all_granted_sites";
    add.disabled ||= rows.length >= MAX_SITE_RULES;
    save.disabled ||= conflict || !changed && !missingAccess;
    reload.hidden = !changed;
    for (const row of rows) for (const input of [row.host, row.http, row.https, row.subdomains, row.remove]) input.disabled = !loaded || busy;
    for (const button of excludedList.querySelectorAll("button")) button.disabled = !loaded || busy;
    setText(summary, policy.mode === "all_granted_sites"
      ? allGranted ? "Региональный профиль работает на всех HTTP/HTTPS-сайтах, кроме сохранённых исключений. Примените профиль после изменения режима."
        : "Для всех сайтов нужен доступ Chrome. Нажмите «Все сайты» и разрешите доступ."
      : missingAccess ? "Для части доменов нужен доступ Chrome. Нажмите «Сохранить сайты» и разрешите доступ."
        : "Региональный профиль работает только на доменах из списка с выданным доступом Chrome. После сохранения примените профиль.");
    setText(draftState, conflict ? "Список сайтов изменился в другом окне. Загрузите сохранённые сайты перед дальнейшим сохранением."
      : changed ? "Есть несохранённые изменения сайтов." : policy.include.length ? "Список сайтов сохранён." : "Список пуст. Ни один сайт не выбран.");
    window.dispatchEvent(new CustomEvent(SITE_DRAFT_EVENT, { detail: { blocked: busy || changed && policy.mode === "selected_sites" } }));
  };

  const appendRow = (rule?: SiteRule): DomainRow => {
    const element = document.createElement("div"); element.className = "site-domain-row";
    const id = `site-domain-${++rowId}`;
    const label = document.createElement("label"); label.className = "site-domain-input";
    const name = document.createElement("span"); name.className = "visually-hidden"; setText(name, "Домен");
    const host = document.createElement("input"); host.id = id; host.name = "host"; host.placeholder = "example.com";
    host.autocomplete = "off"; host.spellcheck = false; host.value = rule?.host ?? ""; host.setAttribute("aria-describedby", `${id}-error`);
    label.append(name, host);
    const checks = document.createElement("div"); checks.className = "site-checks";
    const check = (key: string, text: string, checked: boolean): HTMLInputElement => {
      const wrapper = document.createElement("label"), input = document.createElement("input"), caption = document.createElement("span");
      input.type = "checkbox"; input.name = key; input.checked = checked; setText(caption, text); wrapper.append(input, caption); checks.append(wrapper); return input;
    };
    const http = check("http", "HTTP", rule?.schemes.includes("http") ?? false);
    const https = check("https", "HTTPS", rule?.schemes.includes("https") ?? true);
    const subdomains = check("subdomains", "Включая поддомены", rule?.includeSubdomains ?? false);
    const remove = document.createElement("button"); remove.type = "button"; remove.className = "site-remove";
    const cross = document.createElement("span"); cross.textContent = "×"; cross.setAttribute("aria-hidden", "true");
    const removeName = document.createElement("span"); removeName.className = "visually-hidden"; setText(removeName, "Удалить домен"); remove.append(cross, removeName);
    const error = document.createElement("span"); error.id = `${id}-error`; error.className = "field-error site-domain-error";
    const row = { element, host, http, https, subdomains, remove, error };
    const change = (): void => { host.removeAttribute("aria-invalid"); setPlainText(error, ""); update(); };
    host.addEventListener("input", change);
    for (const input of [http, https, subdomains]) input.addEventListener("change", change);
    remove.addEventListener("click", () => {
      if (busy) return;
      const index = rows.indexOf(row); rows.splice(index, 1); element.remove();
      if (!rows.length) appendRow();
      update(); (rows[Math.min(index, rows.length - 1)]?.host ?? add).focus();
    });
    element.append(label, checks, remove, error); list.append(element); rows.push(row); return row;
  };
  const replaceRows = (): void => {
    list.replaceChildren(); rows = [];
    for (const rule of policy.include) appendRow(rule);
    if (!rows.length) appendRow();
    baseline = JSON.stringify(policy.include); revision = policy.policyRevision;
  };
  const adoptWrite = (next: SitePolicy, replace: boolean, expectedRevision: number): void => {
    if (revision === expectedRevision) revision = next.policyRevision;
    policy = next;
    if (replace) replaceRows();
  };
  const renderExclusions = (): void => {
    exclusions.hidden = !policy.exclude.length; excludedList.replaceChildren();
    for (const [index, rule] of policy.exclude.entries()) {
      const line = document.createElement("div"); line.className = "site-row";
      const host = document.createElement("span"); setPlainText(host, `${rule.schemes.join(" / ")}://${rule.includeSubdomains ? "*." : ""}${rule.host}`);
      const remove = document.createElement("button"); remove.type = "button"; setText(remove, "Удалить");
      remove.addEventListener("click", () => {
        if (busy || !loaded) return;
        const draft = policyToDraft(policy); const expected = policy.policyRevision; busy = true; update();
        void saveSitePolicy({ ...draft, exclude: draft.exclude.filter((_, position) => position !== index) }, expected)
          .then(async (next) => { adoptWrite(next, false, expected); show("Исключение удалено. Примените профиль."); await refresh(); })
          .catch((error: unknown) => show(error instanceof Error ? error.message : String(error)))
          .finally(() => { busy = false; update(); });
      });
      line.append(host, remove); excludedList.append(line);
    }
  };
  const refresh = async (force = false): Promise<void> => {
    const request = ++sequence;
    const [next, granted] = await Promise.all([loadSitePolicy(), chrome.permissions.contains({ origins: ALL_ORIGINS })]);
    const access = await Promise.all(next.include.map((rule) => chrome.permissions.contains({ origins: ruleOrigins(rule) })));
    if (request !== sequence) return;
    const changed = dirty(); policy = next; allGranted = granted; missingAccess = access.some((allowed) => !allowed);
    if (force || !loaded || !changed) {
      if (force || !loaded || baseline !== JSON.stringify(next.include)) replaceRows();
      revision = next.policyRevision;
    }
    loaded = true; renderExclusions(); update();
  };
  const switchMode = (mode: SitePolicy["mode"]): void => {
    if (!loaded || busy || mode === policy.mode && (mode === "selected_sites" || allGranted)) return;
    const draft = { ...policyToDraft(policy), mode }; const expected = policy.policyRevision;
    // A real all-sites mode requests both schemes in this click gesture.
    const permission = mode === "all_granted_sites" && !allGranted ? chrome.permissions.request({ origins: ALL_ORIGINS }) : Promise.resolve(true);
    busy = true; update(); show("Выполняется…");
    void permission.then(async (allowed) => {
      if (!allowed) { show("Доступ ко всем сайтам не выдан. Режим не изменён."); return; }
      const next = await saveSitePolicy(draft, expected);
      adoptWrite(next, false, expected); show("Режим сохранён. Примените профиль и перезагрузите выбранные страницы.");
    }).catch((error: unknown) => show(error instanceof Error ? error.message : String(error)))
      .finally(async () => { try { await refresh(); } catch { show("Не удалось прочитать список сайтов."); } busy = false; update(); });
  };
  all.addEventListener("click", () => switchMode("all_granted_sites"));
  selected.addEventListener("click", () => switchMode("selected_sites"));
  add.addEventListener("click", () => { if (!loaded || busy || rows.length >= MAX_SITE_RULES) return; const row = appendRow(); update(); row.host.focus(); });
  reload.addEventListener("click", () => { if (!busy) void refresh(true).catch(() => show("Не удалось прочитать список сайтов.")); });
  form.addEventListener("submit", (event) => {
    event.preventDefault(); if (!loaded || busy) return;
    if (revision !== policy.policyRevision) { show("Список сайтов изменился в другом окне. Загрузите сохранённые сайты перед дальнейшим сохранением."); return; }
    const rules: SiteRule[] = []; const seen = new Set<string>(); let invalid: DomainRow | null = null;
    for (const row of rows) {
      setPlainText(row.error, ""); row.host.removeAttribute("aria-invalid");
      if (!row.host.value.trim()) continue;
      try {
        const rule = normalizeSiteRule({ host: row.host.value, schemes: [row.http.checked ? "http" : null, row.https.checked ? "https" : null].filter(Boolean), includeSubdomains: row.subdomains.checked });
        const key = JSON.stringify(rule);
        if (seen.has(key)) throw new Error("Правило сайта повторяется.");
        seen.add(key); rules.push(rule);
      } catch (error) { row.host.setAttribute("aria-invalid", "true"); setText(row.error, error instanceof Error ? error.message : "Некорректный хост."); invalid ??= row; }
    }
    if (invalid) { invalid.host.focus(); show("Исправьте отмеченные домены."); return; }
    const draft = { ...policyToDraft(policy), include: rules }; const expected = revision;
    const origins = [...new Set(rules.flatMap(ruleOrigins))];
    const permission = origins.length ? chrome.permissions.request({ origins }) : Promise.resolve(true);
    busy = true; update();
    void permission.then(async (allowed) => {
      const next = await saveSitePolicy(draft, expected);
      adoptWrite(next, true, expected);
      show(allowed ? "Сайты сохранены. Примените профиль и перезагрузите выбранные страницы." : "Сайты сохранены, но доступ не выдан. Разрешите доступ перед применением.");
      await refresh();
    }).catch((error: unknown) => show(error instanceof Error ? error.message : String(error)))
      .finally(() => { busy = false; update(); });
  });
  for (const event of [chrome.permissions.onAdded, chrome.permissions.onRemoved]) event.addListener(() => { void refresh().catch(() => show("Не удалось прочитать список сайтов.")); });
  chrome.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes.sitePolicy) void refresh().catch(() => show("Не удалось прочитать список сайтов.")); });
  void refresh().catch(() => show("Не удалось прочитать список сайтов."));
}
