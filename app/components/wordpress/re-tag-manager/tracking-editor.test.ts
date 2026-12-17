/**
 * Run: npx vite-node app/components/wordpress/re-tag-manager/tracking-editor.test.ts
 *
 * Tag manager (inside CTA Buttons): the checks on the owner's own Google /
 * Meta events. The app has no test runner; this exits non-zero on the first
 * failure. (Moved from re-appointment/cta.test.ts with the editor.)
 */
import assert from "node:assert/strict";
import { ruleProblem, rulesHaveProblems } from "./tracking-editor";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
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

console.log(`\n${passed} passed`);
