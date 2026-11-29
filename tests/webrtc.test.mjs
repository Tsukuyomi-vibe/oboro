import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { webRtcSetting } from "./helpers/webrtc-setting.mjs";
import { optionsPage, exampleProfile, testSitePolicy } from "./helpers/options-page.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const compiled = await build({ entryPoints: ["src/privacy/webrtc.ts"], absWorkingDir: root, bundle: true, write: false, format: "esm", platform: "browser", logLevel: "silent" });
const api = await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString("base64")}`);
function harness(options = {}, initial) {
  const model = webRtcSetting(options), data = initial === undefined ? {} : { webRtcProtection: structuredClone(initial) };
  const faults = { write: false, drop: false };
  const storage = { async get(key) { return structuredClone(Object.hasOwn(data, key) ? { [key]: data[key] } : {}); },
    async set(values) { if (faults.write) throw Error("synthetic write fault"); if (!faults.drop) Object.assign(data, structuredClone(values)); } };
  globalThis.chrome = { permissions: { contains: async () => model.state.permission }, privacy: { network: { webRTCIPHandlingPolicy: model.setting } } };
  return { ...model, data, faults, storage, controller: new api.WebRtcProtection(storage) };
}

test("WebRTC defaults are passive; enabling requires an explicit privacy permission", async () => {
  const h = harness();
  assert.equal((await h.controller.reconcile()).status, "off");
  await assert.rejects(h.controller.setEnabled(true), /Разрешите/);
  assert.deepEqual(h.data, {}); assert.deepEqual(h.state.calls, []);
  for (const invalid of ["true", 1, null, {}, { blockNonProxiedUdp: true, unexpected: true }]) {
    if (invalid !== null) assert.throws(() => api.parseWebRtcPreferences(invalid));
  }
});

test("WebRTC uses native regular policy; disabling releases only oboro's override", async () => {
  const h = harness({ permission: true, value: "default_public_interface_only" });
  const active = await h.controller.setEnabled(true);
  assert.equal(active.status, "active"); assert.equal(active.effectiveBlocked, true);
  assert.deepEqual(h.state.calls.find(([op]) => op === "set"), ["set", { value: "disable_non_proxied_udp", scope: "regular" }]);
  assert.equal(h.data.webRtcProtection.blockNonProxiedUdp, true);
  h.state.value = "default_public_and_private_interfaces";
  assert.equal((await h.controller.setEnabled(false)).status, "off");
  assert.equal(h.state.ownValue, undefined);
  assert.equal(h.state.value, "default_public_and_private_interfaces");
  assert.equal(h.state.calls.filter(([op]) => op === "set").length, 1);
});

test("WebRTC desired protection restores at worker restart; absent preferences release a stale override", async () => {
  const h = harness({ permission: true }, { blockNonProxiedUdp: true });
  assert.equal((await h.controller.reconcile()).status, "active");
  h.state.ownValue = undefined; h.state.calls.length = 0;
  assert.equal((await new api.WebRtcProtection(h.storage).reconcile()).status, "active");
  assert.ok(h.state.calls.some(([op]) => op === "set"));
  delete h.data.webRtcProtection;
  assert.equal((await new api.WebRtcProtection(h.storage).reconcile()).status, "off");
  assert.equal(h.state.ownValue, undefined);
});

test("WebRTC external policies/controllers are reported; disabling clears a dormant own override", async () => {
  for (const control of ["not_controllable", "controlled_by_other_extensions"]) {
    const h = harness({ permission: true, control }, { blockNonProxiedUdp: true });
    let view = await h.controller.reconcile();
    assert.equal(view.status, "limited"); assert.equal(view.effectiveBlocked, false);
    assert.ok(view.reason); assert.equal(h.state.calls.some(([op]) => op === "set"), false);
    h.state.ownValue = "disable_non_proxied_udp";
    view = await h.controller.setEnabled(false);
    assert.equal(view.status, "off"); assert.equal(h.state.ownValue, undefined);
    assert.equal(h.state.control, control);
  }
});

test("WebRTC denied/lost permissions and missing native API never report successful protection", async () => {
  const h = harness({}, { blockNonProxiedUdp: true });
  assert.equal((await h.controller.reconcile()).needsPermission, true);
  assert.equal((await h.controller.state()).status, "limited");
  h.state.permission = true;
  assert.equal((await h.controller.reconcile()).status, "active");
  h.state.permission = false;
  assert.equal((await h.controller.reconcile()).status, "limited");
  h.state.permission = true; delete globalThis.chrome.privacy;
  assert.equal((await h.controller.reconcile()).status, "limited");
});

test("WebRTC set/clear/read/storage faults remain visible and can be retried", async () => {
  const h = harness({ permission: true });
  h.state.dropSet = true;
  assert.equal((await h.controller.setEnabled(true)).status, "error");
  h.state.dropSet = false; h.state.setFault = true;
  assert.equal((await h.controller.reconcile()).status, "error");
  h.state.setFault = false;
  assert.equal((await h.controller.reconcile()).status, "active");
  h.state.clearFault = true;
  assert.equal((await h.controller.setEnabled(false)).status, "error");
  h.state.clearFault = false;
  assert.equal((await h.controller.reconcile()).status, "off");
  h.state.getFault = true;
  assert.equal((await h.controller.state()).status, "error");
  h.state.getFault = false; h.faults.drop = true;
  await assert.rejects(h.controller.setEnabled(true), /сохранить/);
  h.faults.write = true;
  await assert.rejects(h.controller.setEnabled(true), /write fault/);
  assert.equal(h.state.ownValue, undefined);
});

test("WebRTC UI requests permission in the gesture, applies independently, persists and releases", async t => {
  const ui = optionsPage({ language: null }); t.after(ui.close); await ui.flush();
  assert.equal(ui.query("#webrtc-enabled").checked, false);
  assert.equal(ui.query("#webrtc-status").textContent, "oboro rule is off");
  ui.click("#webrtc-enabled");
  assert.ok(ui.calls.includes("permission.request"));
  await ui.flush();
  assert.equal(ui.snapshot().webRtcProtection.blockNonProxiedUdp, true);
  assert.equal(ui.query("#webrtc-status").textContent, "Blocking is active");
  assert.equal(ui.webRtc.state.ownValue, "disable_non_proxied_udp");
  assert.equal(ui.query("#master-enabled").checked, false);
  assert.deepEqual(ui.installed(), { main: [], bridge: [], rules: [] });
  const restarted = optionsPage({ initial: ui.snapshot(), privacyPermission: true }); t.after(restarted.close); await restarted.flush();
  assert.equal(restarted.query("#webrtc-status").textContent, "Блокировка активна");
  ui.click("#webrtc-enabled"); await ui.flush();
  assert.equal(ui.query("#webrtc-status").textContent, "oboro rule is off");
  assert.equal(ui.webRtc.state.ownValue, undefined);
});

test("WebRTC UI denial preserves the previous choice and a permission grant does not disable an active regional profile", async t => {
  const ui = optionsPage({ profile: exampleProfile(), policy: testSitePolicy(), origins: ["https://example.com/*"] });
  t.after(ui.close); await ui.flush(); ui.click("#apply-profile"); await ui.flush();
  assert.equal(ui.query("#status-label").textContent, "Применено к документам");
  ui.faults.denyPermission = true; ui.click("#webrtc-enabled"); await ui.flush();
  assert.equal(ui.query("#webrtc-enabled").checked, false);
  assert.match(ui.query("#webrtc-feedback").textContent, /не выдано/);
  assert.equal(ui.webRtc.state.ownValue, undefined);
  ui.faults.denyPermission = false; ui.click("#webrtc-enabled"); await ui.flush();
  assert.equal(ui.query("#webrtc-status").textContent, "Блокировка активна");
  assert.equal(ui.query("#status-label").textContent, "Применено к документам");
  assert.equal(ui.installed().main.length, 1);
});

test("WebRTC UI restores an imported request without silently requesting permission", async t => {
  const ui = optionsPage({ initial: { webRtcProtection: { blockNonProxiedUdp: true } } }); t.after(ui.close); await ui.flush();
  assert.equal(ui.query("#webrtc-status").textContent, "Ограничено");
  assert.equal(ui.query("#webrtc-retry").hidden, false);
  assert.equal(ui.calls.includes("permission.request"), false);
  ui.click("#webrtc-retry"); await ui.flush();
  assert.equal(ui.query("#webrtc-status").textContent, "Блокировка активна");
  const select = ui.query("[data-language-select]"); select.value = "en"; select.dispatchEvent(new ui.window.Event("change"));
  assert.equal(ui.query("#webrtc-status").textContent, "Blocking is active");
  assert.equal(ui.query("#webrtc-enabled").checked, true);
});
