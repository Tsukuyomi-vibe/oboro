import { controlRequest } from "../control/client";
import type { WebRtcState } from "../privacy/webrtc";
import { WEBRTC_PREFERENCES_KEY } from "../privacy/webrtc";
import { setText } from "./i18n";

export function mountWebRtcProtection(): void {
  const toggle = document.querySelector<HTMLInputElement>("#webrtc-enabled");
  const label = document.getElementById("webrtc-status");
  const details = document.getElementById("webrtc-details");
  const retry = document.querySelector<HTMLButtonElement>("#webrtc-retry");
  const feedback = document.getElementById("webrtc-feedback");
  if (!toggle || !label || !details || !retry || !feedback) return;
  let busy = false; let ready = false; let sequence = 0; let state: WebRtcState | null = null;
  const controls = (): void => { toggle.disabled = busy || !ready; retry.disabled = busy || !ready; };
  const refresh = async (): Promise<void> => {
    const request = ++sequence;
    try {
      const next = await controlRequest("webrtc.state") as WebRtcState;
      if (request !== sequence) return;
      state = next; ready = true; toggle.checked = next.enabled;
      setText(label, next.status === "active" ? "Блокировка активна" : next.status === "off" ? "Правило oboro отключено" : next.status === "limited" ? "Ограничено" : "Ошибка");
      label.closest(".status")?.setAttribute("data-state", { active: "READY", off: "OFF", limited: "LIMITED", error: "ERROR" }[next.status]);
      setText(details, next.reason ?? (next.status === "active" ? "Chrome подтвердил запрет UDP WebRTC вне прокси. Перезагрузите открытые страницы."
        : next.effectiveBlocked ? "oboro не управляет настройкой. Блокировка включена другой настройкой Chrome." : "oboro не ограничивает WebRTC. Действуют настройки Chrome."));
      retry.hidden = next.status === "active" || next.status === "off";
      setText(retry, next.needsPermission ? "Разрешить и включить" : "Повторить применение");
    } catch (error) {
      if (request !== sequence) return;
      ready = false; setText(label, "Ошибка чтения"); setText(details, error instanceof Error ? error.message : "Не удалось прочитать настройку WebRTC/UDP.");
    }
    controls();
  };
  const save = (enabled: boolean): void => {
    if (busy || !ready) return;
    // Request in the click/change gesture, before any await or worker RPC.
    const permission = enabled ? chrome.permissions.request({ permissions: ["privacy"] }) : Promise.resolve(true);
    busy = true; ++sequence; controls(); setText(feedback, "Выполняется…");
    void permission.then(async (allowed) => {
      if (!allowed) { setText(feedback, "Разрешение не выдано. Настройка WebRTC/UDP не изменена."); return; }
      await controlRequest("webrtc.set", { enabled });
      setText(feedback, "Настройка сохранена. Результат применения показан выше.");
    }).catch((error: unknown) => { setText(feedback, error instanceof Error ? error.message : "Не удалось сохранить настройку WebRTC/UDP."); })
      .finally(async () => { await refresh(); busy = false; controls(); });
  };
  toggle.addEventListener("change", () => save(toggle.checked));
  retry.addEventListener("click", () => save(state?.enabled ?? false));
  chrome.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes[WEBRTC_PREFERENCES_KEY] && !busy) void refresh(); });
  for (const event of [chrome.permissions.onAdded, chrome.permissions.onRemoved]) event.addListener(() => { if (!busy) void refresh(); });
  window.setInterval(() => { if (!busy && document.visibilityState === "visible") void refresh(); }, 1500);
  void refresh();
}
