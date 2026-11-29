import test from "node:test";
import assert from "node:assert/strict";
import { optionsPage, exampleProfile, testSitePolicy } from "./helpers/options-page.mjs";

async function page(t, options) { const ui = optionsPage(options); t.after(ui.close); await ui.flush(); return ui; }
const rows = ui => [...ui.document.querySelectorAll(".site-domain-row")];
const policyWrites = ui => ui.messages.filter(message => message.operation === "policy.save");

test("domain rows have independent schemes/subdomains; blank rows never become rules or permissions", async t => {
  const ui = await page(t, { profile: exampleProfile() });
  assert.equal(rows(ui).length, 1); assert.equal(ui.query("#save-sites").disabled, true);
  ui.siteField(0, "host", " Example.COM "); ui.siteField(0, "http", true); ui.siteField(0, "subdomains", true);
  assert.equal(ui.query("#apply-profile").disabled, true);
  ui.click("#add-site-row"); ui.siteField(1, "host", "second.example"); ui.siteField(1, "https", false); ui.siteField(1, "http", true);
  ui.click("#add-site-row");
  assert.equal(ui.document.activeElement, rows(ui)[2].querySelector('[name="host"]'));
  assert.equal(ui.permissionRequests.length, 0);
  ui.click("#save-sites");
  assert.deepEqual(ui.permissionRequests[0], { origins: ["http://*.example.com/*", "https://*.example.com/*", "http://second.example/*"] });
  await ui.flush();
  assert.deepEqual(ui.snapshot().sitePolicy.include, [
    { host: "example.com", schemes: ["http", "https"], includeSubdomains: true },
    { host: "second.example", schemes: ["http"], includeSubdomains: false }
  ]);
  assert.equal(rows(ui).length, 2); assert.equal(ui.query("#apply-profile").disabled, false);
  const restart = await page(t, { profile: exampleProfile(), policy: ui.snapshot().sitePolicy });
  assert.equal(rows(restart)[0].querySelector('[name="http"]').checked, true);
  assert.equal(rows(restart)[1].querySelector('[name="https"]').checked, false);
});

test("invalid and duplicate rows are validated locally before any permission or save", async t => {
  const ui = await page(t, { profile: exampleProfile(), language: null });
  ui.siteField(0, "host", "https://example.com/path"); ui.click("#add-site-row"); ui.siteField(1, "host", "valid.example");
  ui.click("#save-sites"); await ui.flush();
  assert.match(rows(ui)[0].querySelector(".field-error").textContent, /exact host/);
  assert.equal(ui.document.activeElement, rows(ui)[0].querySelector('[name="host"]'));
  assert.equal(rows(ui)[1].querySelector('[name="host"]').hasAttribute("aria-invalid"), false);
  assert.equal(ui.permissionRequests.length, 0); assert.equal(policyWrites(ui).length, 0);
  ui.siteField(0, "host", "VALID.EXAMPLE"); ui.click("#save-sites");
  assert.notEqual(rows(ui)[1].querySelector(".field-error").textContent, "");
  assert.equal(ui.permissionRequests.length, 0);
  ui.siteField(0, "host", "other.example"); ui.siteField(0, "https", false); ui.click("#save-sites");
  assert.match(rows(ui)[0].querySelector(".field-error").textContent, /HTTP/);
  assert.equal(policyWrites(ui).length, 0);
});

test("removing rows saves an empty selection without revoking existing Chrome grants", async t => {
  const ui = await page(t, { profile: exampleProfile(), policy: testSitePolicy(), origins: ["https://example.com/*"] });
  ui.click(".site-remove"); assert.equal(rows(ui).length, 1);
  assert.equal(rows(ui)[0].querySelector('[name="host"]').value, "");
  assert.equal(ui.query("#apply-profile").disabled, true);
  ui.click("#save-sites"); await ui.flush();
  assert.deepEqual(ui.snapshot().sitePolicy.include, []);
  assert.deepEqual(ui.snapshot().sitePolicy.exclude, testSitePolicy().exclude);
  assert.equal(ui.permissionRequests.length, 0);
  assert.equal((await ui.control("activation.state")).result.currentSite.granted, true);
});

test("switching modes retains unsaved domain edits; only an all-sites click requests broad permission", async t => {
  const ui = await page(t, { profile: exampleProfile(), policy: testSitePolicy() });
  ui.siteField(0, "host", "draft.example"); ui.changeMode("all_granted_sites");
  assert.deepEqual(ui.permissionRequests[0], { origins: ["http://*/*", "https://*/*"] });
  await ui.flush();
  assert.equal(ui.snapshot().sitePolicy.include[0].host, "example.com");
  assert.equal(ui.query("#site-editor").hidden, true);
  assert.equal(ui.query("#apply-profile").disabled, false);
  ui.changeMode("selected_sites"); await ui.flush();
  assert.equal(rows(ui)[0].querySelector('[name="host"]').value, "draft.example");
  assert.equal(ui.query("#save-sites").disabled, false);
  assert.equal(ui.query("#apply-profile").disabled, true);
  ui.click("#save-sites"); await ui.flush();
  assert.equal(ui.snapshot().sitePolicy.include[0].host, "draft.example");
  assert.deepEqual(ui.snapshot().sitePolicy.exclude, testSitePolicy().exclude);
  assert.equal(ui.query("#apply-profile").disabled, false);
});

test("external policy changes preserve the draft and require reloading before overwriting", async t => {
  const ui = await page(t, { profile: exampleProfile(), policy: testSitePolicy() });
  ui.siteField(0, "host", "my-draft.example");
  const next = { ...testSitePolicy(), policyRevision: 2, include: [{ host: "external.example", schemes: ["http"], includeSubdomains: false }] };
  await ui.externalPolicy(next);
  assert.equal(rows(ui)[0].querySelector('[name="host"]').value, "my-draft.example");
  assert.equal(ui.query("#save-sites").disabled, true);
  assert.match(ui.query("#site-draft-state").textContent, /другом окне/);
  ui.submit("#site-form"); await ui.flush();
  assert.equal(ui.permissionRequests.length, 0); assert.equal(policyWrites(ui).length, 0);
  ui.click("#reload-sites"); await ui.flush();
  assert.equal(rows(ui)[0].querySelector('[name="host"]').value, "external.example");
  ui.siteField(0, "host", "after-reload.example"); ui.click("#save-sites"); await ui.flush();
  assert.equal(policyWrites(ui).at(-1).expectedRevision, 2);
  assert.equal(ui.snapshot().sitePolicy.include[0].host, "after-reload.example");
});

test("backup and Chrome diagnostics are inert, disabled and do not attach action handlers", async t => {
  const ui = await page(t, { profile: exampleProfile() });
  for (const id of ["configuration-panel", "chrome-diagnostics-panel"]) {
    const panel = ui.query(`#${id}`);
    assert.equal(panel.getAttribute("aria-disabled"), "true"); assert.equal(panel.hasAttribute("inert"), true);
    assert.equal(panel.classList.contains("disabled-panel"), true); assert.equal(panel.querySelector("fieldset").disabled, true);
    for (const input of panel.querySelectorAll("button, input")) assert.equal(input.matches(":disabled"), true);
  }
  ui.query("#export-config").dispatchEvent(new ui.window.Event("click"));
  ui.query("#inspect-capabilities").dispatchEvent(new ui.window.Event("click"));
  const file = ui.query("#capability-report"); Object.defineProperty(file, "files", { value: [{ size: 2, text: async () => "{}" }] });
  file.dispatchEvent(new ui.window.Event("change")); await ui.flush();
  for (const operation of ["config.export", "config.preview", "config.import", "activation.inspect", "capability.import"]) {
    assert.equal(ui.messages.some(message => message.operation === operation), false, operation);
  }
  assert.equal(ui.query("#save-profile").disabled, false);
  assert.equal(ui.query("#webrtc-enabled").disabled, false);
});
