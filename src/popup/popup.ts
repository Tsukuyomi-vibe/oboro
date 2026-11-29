import { mountOptionsButton } from "../ui/settings";
import { mountActivationControls } from "../ui/activation";
import { mountCurrentSiteAction } from "../ui/sites";
import { mountUiPreferences } from "../ui/config-preferences";
import { mountWebRtcProtection } from "../ui/webrtc";

mountActivationControls();
mountOptionsButton();
mountCurrentSiteAction();
void mountUiPreferences();
mountWebRtcProtection();
