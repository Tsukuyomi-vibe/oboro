import type { ProfileDraft } from "../profile/types";
import type { SitePolicyDraft } from "../sites/policy";
import { BASE_KEYBOARD_LAYOUT_IDS } from "../keyboard/layouts";
import type { WebRtcPreferences } from "../privacy/webrtc";

export const CONFIG_FORMAT = "oboro-config";
export const CONFIG_SCHEMA_VERSION = 1 as const;
export const EXTENDED_CONFIG_SCHEMA_VERSION = 4 as const;
export const WEBRTC_CONFIG_SCHEMA_VERSION = 5 as const;
export function configurationSchemaVersion(profile: ProfileDraft | null, webRtc?: WebRtcPreferences): 1 | 4 | 5 {
  if (webRtc?.blockNonProxiedUdp) return WEBRTC_CONFIG_SCHEMA_VERSION;
  return profile && !(BASE_KEYBOARD_LAYOUT_IDS as readonly string[]).includes(profile.keyboardLayout)
    ? EXTENDED_CONFIG_SCHEMA_VERSION : CONFIG_SCHEMA_VERSION;
}
export const MAX_CONFIG_BYTES = 1_048_576;
export const CONFIG_UI_RESTORE_KEY = "configurationUiRestore";
export const CONFIG_PERMISSION_HINTS_KEY = "configurationPermissionHints";
export const CONFIG_IMPORT_JOURNAL_KEY = "configurationImportJournal";
export const UI_RESTORE_EVENT = "oboro:restore-ui";

export interface UiPreferences {
  readonly language: "en" | "ru";
  readonly theme: "system" | "light" | "dark";
}
export interface SavedConfiguration {
  readonly profile: ProfileDraft | null;
  readonly sitePolicy: SitePolicyDraft;
  readonly ui: UiPreferences;
  /** Absent in v1-v4; absence means oboro's WebRTC rule is off. */
  readonly webRtc?: WebRtcPreferences;
}
export interface PermissionHints { readonly origins: readonly string[]; }
export interface ConfigurationFile {
  readonly format: typeof CONFIG_FORMAT;
  readonly schemaVersion: typeof CONFIG_SCHEMA_VERSION | typeof EXTENDED_CONFIG_SCHEMA_VERSION | typeof WEBRTC_CONFIG_SCHEMA_VERSION;
  /** Version of the exporter, independent of the portable schema/storage revisions. */
  readonly oboroVersion: string;
  readonly config: SavedConfiguration;
  readonly permissionHints: PermissionHints;
}
export type DecodedConfiguration =
  | { readonly kind: "configuration"; readonly sourceOboroVersion: string; readonly sourceSchemaVersion: number; readonly discardedGeolocationSettings: boolean; readonly file: ConfigurationFile }
  | { readonly kind: "profile"; readonly sourceOboroVersion: null; readonly sourceSchemaVersion: number; readonly discardedGeolocationSettings: boolean; readonly profile: ProfileDraft };
export interface UiRestoreRecord {
  readonly schemaVersion: 1;
  readonly token: string;
  readonly ui: UiPreferences;
}
export interface ConfigurationPreview {
  readonly id: string;
  readonly kind: DecodedConfiguration["kind"];
  readonly sourceOboroVersion: string | null;
  readonly sourceSchemaVersion: number;
  readonly discardedGeolocationSettings: boolean;
  readonly current: SavedConfiguration;
  readonly proposed: SavedConfiguration;
  readonly permissionHints: PermissionHints;
}
export interface ConfigurationImportResult {
  readonly profileRevision: number;
  readonly policyRevision: number;
  readonly missingOrigins: readonly string[];
}
export class ConfigurationError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = "ConfigurationError"; }
}
