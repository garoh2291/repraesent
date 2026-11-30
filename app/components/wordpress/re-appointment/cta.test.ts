/**
 * Run: npx vite-node app/components/wordpress/re-appointment/cta.test.ts
 *
 * CTA Buttons: rule checks, "opens one of our forms", and merging a site scan
 * into the saved list. The app has no test runner; this exits non-zero on the
 * first failure.
 */
import assert from "node:assert/strict";
import type { CtaSiteButton } from "~/lib/wordpress/plugin-settings-types";
import { opensOurForm, ourFormId } from "./constants";
import { groupScan, mergeScan, siteButtonKey } from "./site-scan";
import { ruleProblem, rulesHaveProblems } from "./tracking-editor";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

function site(partial: Partial<CtaSiteButton> & { key: string }): CtaSiteButton {
  return {
    kind: "link",
    label: "",
    href: "",
    sel: "",
    pages: [],
    sitewide: false,
    source: "scan",
    status: "found",
    last_seen: "",
    tracking: [],
    ...partial,
  };
}

test("a Google Ads rule needs AW-…/label", () => {
  assert.equal(ruleProblem({ type: "google_ads", fire: "click", send_to: "AW-123456789/AbC_d-1" }), null);
  assert.equal(ruleProblem({ type: "google_ads", fire: "click", send_to: "AW-123456789" }), "send_to");
  assert.equal(ruleProblem({ type: "google_ads", fire: "click", send_to: "G-ABC/x" }), "send_to");
});

test("event names: letters first, letters/digits/_ only", () => {
  assert.equal(ruleProblem({ type: "ga4", fire: "click", event: "generate_lead" }), null);
  assert.equal(ruleProblem({ type: "gtm", fire: "click", event: "1st" }), "event");
  assert.equal(ruleProblem({ type: "meta", fire: "click", event: "Book now" }), "event");
  assert.equal(ruleProblem({ type: "meta", fire: "click", event: "" }), "event");
});

test("custom code must not be empty or too long", () => {
  assert.equal(ruleProblem({ type: "custom", fire: "click", code: "  " }), "code_empty");
  assert.equal(ruleProblem({ type: "custom", fire: "click", code: "a".repeat(20001) }), "code_too_long");
  assert.equal(ruleProblem({ type: "custom", fire: "click", code: "<script>x()</script>" }), null);
  assert.equal(
    rulesHaveProblems([
      { type: "ga4", fire: "click", event: "ok" },
      { type: "custom", fire: "click", code: "" },
    ]),
    true,
  );
});

test("only our hosted forms in a modal can wait for 'sent'", () => {
  assert.equal(opensOurForm({ action_type: "modal-iframe", url: "https://my.repraesent.com/f/abc_12-3" }), true);
  assert.equal(opensOurForm({ action_type: "modal-iframe", url: "https://my.repraesent.com/f/abc/" }), true);
  assert.equal(opensOurForm({ action_type: "url", url: "https://my.repraesent.com/f/abc" }), false);
  assert.equal(opensOurForm({ action_type: "modal-iframe", url: "https://calendly.com/x" }), false);
  assert.equal(opensOurForm({ action_type: "modal-iframe", url: "https://my.repraesent.com/f/abc/thanks" }), false);
  assert.equal(opensOurForm({ action_type: "modal-iframe", url: "not a url" }), false);
  assert.equal(ourFormId("https://my.repraesent.com/f/abc123"), "abc123");
  assert.equal(ourFormId("https://my.repraesent.com/book/abc123"), null);
});

test("keys: same kind + link → same key; text only matters without a link", () => {
  assert.equal(siteButtonKey("link", "/termin", ""), siteButtonKey("link", "/termin", ""));
  assert.notEqual(siteButtonKey("link", "/termin", ""), siteButtonKey("phone", "/termin", ""));
  assert.equal(siteButtonKey("button", "", "Jetzt starten"), siteButtonKey("button", "", "JETZT STARTEN"));
  assert.notEqual(siteButtonKey("button", "", "A"), siteButtonKey("button", "", "B"));
  assert.match(siteButtonKey("link", "/x", ""), /^[a-z0-9]+$/);
});

test("a re-scan keeps the events on buttons it finds again", () => {
  const rule = { type: "meta" as const, fire: "click" as const, event: "Contact" };
  const saved = [site({ key: "k1", kind: "phone", href: "tel:+49", tracking: [rule] })];
  const found = [site({ key: "k1", kind: "phone", href: "tel:+49", label: "Call", pages: ["/"] })];
  const merged = mergeScan(saved, found);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].tracking, [rule]);
  assert.equal(merged[0].label, "Call");
  assert.equal(merged[0].status, "found");
});

test("a button the scan no longer sees: kept as missing with events, dropped without", () => {
  const rule = { type: "ga4" as const, fire: "click" as const, event: "x" };
  const saved = [
    site({ key: "gone-with-events", href: "/a", tracking: [rule] }),
    site({ key: "gone-plain", href: "/b" }),
    site({ key: "gone-picked", href: "/c", source: "pick" }),
  ];
  const merged = mergeScan(saved, []);
  assert.deepEqual(
    merged.map((b) => [b.key, b.status]),
    [
      ["gone-with-events", "missing"],
      ["gone-picked", "missing"],
    ],
  );
});

test("a moved key (second button on the same link) still finds its events", () => {
  const rule = { type: "meta" as const, fire: "click" as const, event: "Schedule" };
  const saved = [site({ key: "old", href: "/termin", label: "Beratung", tracking: [rule] })];
  const found = [
    site({ key: "new1", href: "/termin", label: "Beratung" }),
    site({ key: "new2", href: "/termin", label: "Termin buchen" }),
  ];
  const merged = mergeScan(saved, found);
  assert.equal(merged.length, 2, "old entry must not linger as missing");
  assert.deepEqual(merged.find((b) => b.key === "new1")?.tracking, [rule]);
  assert.deepEqual(merged.find((b) => b.key === "new2")?.tracking, []);
});

test("a scan: one entry per button across pages and languages", () => {
  const phone = { sel: "footer > a", label: "+49 30 1", href: "tel:+49301", kind: "phone" as const };
  const send = { sel: "#contact-form > button", label: "Senden", href: "", kind: "form" as const };
  const out = groupScan(
    [
      { url: "/", notFound: false, lang: "", buttons: [phone], links: [] },
      { url: "/kontakt", notFound: false, lang: "", buttons: [phone, send], links: [] },
      { url: "/preise", notFound: false, lang: "", buttons: [phone], links: [] },
      { url: "/kontakt", notFound: false, lang: "it-it", buttons: [phone, { ...send, label: "Invia" }], links: [] },
      { url: "/weg", notFound: true, lang: "", buttons: [], links: [] },
    ],
    "2026-11-24T00:00:00Z",
  );
  assert.equal(out.pagesScanned, 3, "language copies and 404s don't count as pages");
  assert.equal(out.found.length, 2);
  const p = out.found.find((b) => b.kind === "phone")!;
  assert.equal(p.sitewide, true);
  assert.deepEqual(p.pages, ["/", "/kontakt", "/preise"]);
  const f = out.found.find((b) => b.kind === "form")!;
  assert.equal(f.label, "Senden", "the source language names the button");
  assert.equal(f.sitewide, false);
});

console.log(`\n${passed} passed`);
