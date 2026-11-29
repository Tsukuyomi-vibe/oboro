import { setText } from "./i18n";
import { loadSitePolicy, saveSitePolicy } from "../control/client";
import { normalizeSiteRule, resolveSite, type SitePolicy, type SiteRule } from "../sites/policy";
import { performSiteAction } from "../sites/actions";
export { mountSites } from "./site-editor";

export function mountCurrentSiteAction(): void {
  const button = document.querySelector<HTMLButtonElement>("#select-current-site");
  const feedback = document.getElementById("feedback");
  if (!button || !feedback) return;
  let rule: SiteRule | null = null;
  let policy: SitePolicy | null = null;
  void Promise.all([chrome.tabs.query({ active: true, currentWindow: true }), loadSitePolicy()]).then(([tabs, current]) => {
    const url = new URL(tabs[0]?.url ?? "");
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("На этой странице подмены недоступны.");
    rule = normalizeSiteRule({ host: url.hostname, schemes: [url.protocol.slice(0, -1)], includeSubdomains: false });
    policy = current; button.disabled = false; setText(button, "Подменять на {0}", url.hostname);
  }).catch(() => { setText(button, "Этот тип страницы не поддерживается"); });
  button.addEventListener("click", () => {
    if (!rule || !policy) return;
    const target = rule; const current = policy;
    const request = performSiteAction("include", target, current, { request: (origins) => chrome.permissions.request({ origins }), save: saveSitePolicy });
    button.disabled = true;
    void request.then(({ granted: allowed, policy: next }) => {
      policy = next;
      const excluded = resolveSite(`${target.schemes[0]}://${target.host}/`, policy).selection === "excluded";
      setText(feedback, excluded ? "Сайт остаётся исключённым. Проверьте список исключений в настройках." : allowed ? "Сайт выбран. Примените профиль в настройках." : "Сайт выбран, но в доступе отказано. Подмены не включены.");
    }).catch((error: unknown) => { setText(feedback, String(error)); }).finally(() => { button.disabled = false; });
  });
}
