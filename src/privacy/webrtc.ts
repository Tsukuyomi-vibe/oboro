import type { ProfileStorage } from "../profile/repository";

export const WEBRTC_PREFERENCES_KEY = "webRtcProtection";
export const WEBRTC_BLOCK_POLICY = "disable_non_proxied_udp";
export interface WebRtcPreferences { readonly blockNonProxiedUdp: boolean; }
export interface WebRtcState {
  readonly enabled: boolean;
  readonly status: "off" | "active" | "limited" | "error";
  readonly effectiveBlocked: boolean | null;
  readonly needsPermission: boolean;
  readonly reason: string | null;
}
export function parseWebRtcPreferences(value: unknown): WebRtcPreferences {
  if (value === undefined || value === null) return { blockNonProxiedUdp: false };
  if (typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some((key) => key !== "blockNonProxiedUdp") ||
      !("blockNonProxiedUdp" in value) || typeof value.blockNonProxiedUdp !== "boolean") {
    throw new Error("Некорректная настройка защиты WebRTC/UDP.");
  }
  return { blockNonProxiedUdp: value.blockNonProxiedUdp };
}
export async function readWebRtcPreferences(storage: ProfileStorage): Promise<WebRtcPreferences> {
  return parseWebRtcPreferences((await storage.get(WEBRTC_PREFERENCES_KEY))[WEBRTC_PREFERENCES_KEY]);
}

const PERMISSION = "Разрешите oboro управлять настройкой WebRTC/UDP кнопкой «Разрешить и включить».";
const UNAVAILABLE = "Настройка WebRTC/UDP недоступна. Перезагрузите расширение и повторите попытку.";
const OTHER_EXTENSION = "Настройкой WebRTC/UDP управляет другое расширение. Измените её в том расширении или отключите его управление.";
const POLICY = "Настройкой WebRTC/UDP управляет политика Chrome. oboro не может изменить её.";
const UNCONFIRMED = "Chrome не подтвердил блокировку WebRTC/UDP. Повторите применение.";
const RELEASE_FAILED = "Chrome не подтвердил снятие правила oboro для WebRTC/UDP. Повторите отключение.";

/** Runs only in the extension worker, inside its shared configuration queue. */
export class WebRtcProtection {
  private released = false;
  private failure: string | null = null;
  constructor(private readonly storage: ProfileStorage) {}

  async state(): Promise<WebRtcState> {
    const preferences = await readWebRtcPreferences(this.storage);
    const enabled = preferences.blockNonProxiedUdp;
    try {
      const permitted = await chrome.permissions.contains({ permissions: ["privacy"] });
      if (!permitted) return { enabled, status: enabled ? "limited" : "off", effectiveBlocked: null, needsPermission: true, reason: enabled ? PERMISSION : null };
      const setting = chrome.privacy?.network?.webRTCIPHandlingPolicy;
      if (!setting) return { enabled, status: "limited", effectiveBlocked: null, needsPermission: false, reason: UNAVAILABLE };
      const current = await setting.get({ incognito: false });
      const effectiveBlocked = current.value === WEBRTC_BLOCK_POLICY;
      const owned = current.levelOfControl === "controlled_by_this_extension";
      if (!enabled) return { enabled, status: owned || this.failure ? "error" : "off", effectiveBlocked, needsPermission: false, reason: owned || this.failure ? RELEASE_FAILED : null };
      const reason = current.levelOfControl === "controlled_by_other_extensions" ? OTHER_EXTENSION
        : current.levelOfControl === "not_controllable" ? POLICY : null;
      return { enabled, status: reason ? "limited" : effectiveBlocked && owned && !this.failure ? "active" : "error",
        effectiveBlocked, needsPermission: false, reason: reason ?? (effectiveBlocked && owned && !this.failure ? null : this.failure ?? UNCONFIRMED) };
    } catch {
      return { enabled, status: "error", effectiveBlocked: null, needsPermission: false, reason: enabled ? UNAVAILABLE : RELEASE_FAILED };
    }
  }

  async reconcile(): Promise<WebRtcState> {
    const preferences = await readWebRtcPreferences(this.storage);
    try {
      if (!await chrome.permissions.contains({ permissions: ["privacy"] })) {
        this.released = false; this.failure = null;
        return this.state();
      }
      const setting = chrome.privacy?.network?.webRTCIPHandlingPolicy;
      if (!setting) return this.state();
      const current = await setting.get({ incognito: false });
      if (preferences.blockNonProxiedUdp) {
        this.released = false;
        if (current.levelOfControl === "controllable_by_this_extension" || current.levelOfControl === "controlled_by_this_extension") {
          if (current.value !== WEBRTC_BLOCK_POLICY || current.levelOfControl !== "controlled_by_this_extension") {
            await setting.set({ value: WEBRTC_BLOCK_POLICY, scope: "regular" });
          }
        }
      } else if (!this.released || current.levelOfControl === "controlled_by_this_extension") {
        // clear removes only oboro's override, including a dormant override
        // hidden by another extension/policy. Never write a captured default.
        await setting.clear({ scope: "regular" });
        this.released = true;
      }
      this.failure = null;
    } catch {
      this.failure = preferences.blockNonProxiedUdp ? UNCONFIRMED : RELEASE_FAILED;
    }
    return this.state();
  }

  async setEnabled(enabled: unknown): Promise<WebRtcState> {
    if (typeof enabled !== "boolean") throw new Error("Некорректная настройка защиты WebRTC/UDP.");
    if (enabled && !await chrome.permissions.contains({ permissions: ["privacy"] })) throw new Error(PERMISSION);
    await this.storage.set({ [WEBRTC_PREFERENCES_KEY]: { blockNonProxiedUdp: enabled } });
    if ((await readWebRtcPreferences(this.storage)).blockNonProxiedUdp !== enabled) throw new Error("Не удалось сохранить настройку WebRTC/UDP.");
    return this.reconcile();
  }
}
