import { mountActivationControls } from "../ui/activation";
import { mountProfileSummary } from "../ui/profile-summary";
import { mountSites } from "../ui/sites";
import { mountProfileEditor } from "../ui/profile-editor";
import { mountConfigurationTransfer } from "../ui/config-transfer";
import { mountWebRtcProtection } from "../ui/webrtc";
import { mountUiPreferences } from "../ui/config-preferences";

mountActivationControls();
mountProfileSummary();
mountProfileEditor();
mountSites();
mountConfigurationTransfer();
mountWebRtcProtection();
if (document.getElementById("configuration-panel")?.getAttribute("aria-disabled") === "true") void mountUiPreferences();
