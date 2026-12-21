/**
 * Adapted contract tests (same approved deviation as the WorkSpace copy:
 * this page is React, which cannot mount under the skill's stub document,
 * so these tests exercise the built entry modules through the runtime's
 * registry contract in Node, plus manifest/network consistency. Browser
 * checks cover page-visible effects.)
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// Tests live at <copy>/tests (imports ../dist/*) and are also copied to
// <copy>/dist/tests (imports ../*). Support both locations.
const distDir = existsSync(join(here, "..", "agent-manifest.json"))
  ? join(here, "..")
  : join(here, "..", "dist");

const manifest = JSON.parse(readFileSync(join(distDir, "agent-manifest.json"), "utf8"));
const network = JSON.parse(readFileSync(join(distDir, "techsource_assistant.network.json"), "utf8"));

const localModule = await import(pathToFileURL(join(distDir, "site-actions.js")).href);
const bridgeModule = await import(pathToFileURL(join(distDir, "bridge", "bridge-actions.js")).href);

function registry(registerFn) {
  const defs = new Map();
  registerFn({
    register(definition) {
      assert.ok(!defs.has(definition.name), `duplicate action ${definition.name}`);
      defs.set(definition.name, definition);
    },
  });
  return defs;
}

const local = registry(localModule.registerActions);
const bridge = registry(bridgeModule.registerActions);
const exec = (defs, name, args = {}) => defs.get(name).execute(args);
const stateOf = () => exec(local, "get_techsource_state", {});

test("manifest agentTools match registered local actions exactly", () => {
  assert.deepEqual([...local.keys()].sort(), [...manifest.actions.agentTools].sort());
  assert.equal(local.size, 11);
  for (const def of local.values()) {
    assert.ok(def.effect === "read" || def.effect === "write", `${def.name} effect`);
    assert.notEqual(def.availability, "bridge", `${def.name} must be local-only`);
    assert.equal(def.inputSchema.additionalProperties, false, `${def.name} schema rejects extra keys`);
  }
  assert.equal(manifest.networks[0].name, "techsource_assistant");
  assert.equal(manifest.networks[0].front_man, "techsource_assistant");
  const front = network.tools.find((t) => t.name === "techsource_assistant");
  assert.ok(front, "front agent present in generated network");
  assert.deepEqual(
    [...front.tools].sort(),
    manifest.actions.agentTools.map((n) => `website_${n}`).sort(),
  );
});

test("bridge shares exactly the seven public reads, exact test origins, no wildcard", () => {
  assert.deepEqual(
    [...bridge.keys()].sort(),
    [
      "calculate_quotation",
      "check_availability",
      "check_compatibility",
      "compare_products",
      "estimate_delivery",
      "get_product_details",
      "search_products",
    ],
  );
  for (const def of bridge.values()) {
    assert.equal(def.effect, "read", def.name);
    assert.equal(def.availability, "bridge", def.name);
    assert.deepEqual(def.callerOrigins, ["http://localhost:8080"], def.name);
    assert.ok(!def.callerOrigins.includes("*"), def.name);
  }
  assert.ok(!bridge.has("get_techsource_state"), "visitor state never crosses the bridge");
  assert.ok(!bridge.has("add_to_quote"), "no writes through the bridge");
});

test("search_products finds by measurement/SKU and excludes out-of-stock when asked", () => {
  const laptops16 = exec(local, "search_products", { query: "16gb laptop" });
  assert.ok(laptops16.products.some((p) => p.sku === "TS-LAP-002"), "16GB Air14-B found");
  assert.ok(!laptops16.products.some((p) => p.sku === "TS-LAP-001"), "8GB Air14-A excluded");
  const sku = exec(local, "search_products", { query: "TS-PER-001" });
  assert.equal(sku.count, 1);
  assert.equal(sku.products[0].model, "Key100");
  const inStock = exec(local, "search_products", { inStockOnly: true });
  assert.ok(inStock.products.every((p) => p.onHand > 0));
  assert.ok(!inStock.products.some((p) => p.sku === "TS-LAP-003"), "zero-stock Air15-C excluded");
});

test("get_product_details returns terms, specs and inventory for Key100", () => {
  const d = exec(local, "get_product_details", { sku: "TS-PER-001" });
  assert.equal(d.terms.unitPaise, 69500, "Rs.695 list in paise");
  assert.deepEqual(
    { minimum: d.terms.minimum, pack: d.terms.pack, maximum: d.terms.maximum },
    { minimum: 5, pack: 5, maximum: 1000 },
  );
  assert.equal(d.inventory.onHand, 100);
  assert.ok(d.specs.some((s) => s.key === "kind" && s.value === "Keyboard"));
  assert.equal(d.warranty.months, 12);
});

test("check_availability covers full, partial and unknown-replenishment backorder", () => {
  const full = exec(local, "check_availability", { sku: "TS-LAP-001", quantity: 18 });
  assert.equal(full.fulfilment, "full");
  assert.equal(full.now, 18);
  assert.equal(full.remaining, 0);
  const partial = exec(local, "check_availability", { sku: "TS-LAP-001", quantity: 19 });
  assert.equal(partial.fulfilment, "partial");
  assert.equal(partial.now, 18);
  assert.equal(partial.remaining, 1);
  assert.equal(partial.replenishmentDays, 7);
  const unknown = exec(local, "check_availability", { sku: "TS-LAP-008", quantity: 1 });
  assert.equal(unknown.fulfilment, "backorder");
  assert.equal(unknown.replenishmentDays, null, "unknown is null, never zero or invented");
});

test("compare_products keeps order/rows and refuses duplicate or cross-category pairs", () => {
  const cmp = exec(local, "compare_products", { skus: ["TS-LAP-002", "TS-LAP-001"] });
  assert.deepEqual(cmp.skus, ["TS-LAP-002", "TS-LAP-001"]);
  assert.equal(cmp.rows.length, 5, "laptop spec rows");
  const ram = cmp.rows.find((r) => r.key === "ramGB");
  assert.deepEqual(ram.values, [16, 8]);
  const dup = exec(local, "compare_products", { skus: ["TS-LAP-001", "TS-LAP-001"] });
  assert.equal(dup.ok, false);
  const cross = exec(local, "compare_products", { skus: ["TS-LAP-001", "TS-MON-001"] });
  assert.equal(cross.ok, false);
  assert.equal(cross.field, "skus");
});

test("check_compatibility returns all three statuses in both orientations", () => {
  const fwd = exec(local, "check_compatibility", { productSku: "TS-MEM-001", hostSku: "TS-LAP-001" });
  assert.equal(fwd.status, "compatible", "Core8 explicitly qualified for Air14-A");
  const rev = exec(local, "check_compatibility", { productSku: "TS-LAP-001", hostSku: "TS-MEM-001" });
  assert.equal(rev.status, "compatible");
  const unverified = exec(local, "check_compatibility", { productSku: "TS-LAP-001", hostSku: "TS-MON-001" });
  assert.equal(unverified.status, "unverified", "matching HDMI alone does not confirm");
  const incompat = exec(local, "check_compatibility", { productSku: "TS-LAP-001", hostSku: "TS-MON-004" });
  assert.equal(incompat.status, "incompatible", "HDMI vs DisplayPort direct mismatch");
  const incompatRev = exec(local, "check_compatibility", { productSku: "TS-MON-004", hostSku: "TS-LAP-001" });
  assert.equal(incompatRev.status, "incompatible");
});

test("calculate_quotation discount tiers round once per line (hand totals)", () => {
  const line = (qty) =>
    exec(local, "calculate_quotation", {
      lines: [{ sku: "TS-PER-001", quantity: qty }],
      zoneId: "metro",
    }).lines[0];
  // Rs.695 list; tiers 10+ 2%, 25+ 4%, 50+ 6%, 100+ 8%
  assert.equal(line(5).netPaise, 347500);
  assert.equal(line(5).discountBps, 0);
  assert.equal(line(10).discountPaise, 13900);
  assert.equal(line(10).netPaise, 681100);
  assert.equal(line(25).discountPaise, 69500);
  assert.equal(line(25).netPaise, 1668000);
  assert.equal(line(50).discountPaise, 208500);
  assert.equal(line(100).discountPaise, 556000);
  assert.equal(line(100).netPaise, 6394000);
});

test("free delivery threshold at Rs.100,000 subtotal, both sides", () => {
  const below = exec(local, "calculate_quotation", {
    lines: [{ sku: "TS-PER-001", quantity: 150 }],
    zoneId: "metro",
  });
  assert.equal(below.totals.subtotalPaise, 9591000);
  assert.equal(below.totals.deliveryPaise, 25000, "metro fee applies below threshold");
  assert.equal(below.totals.totalExGstPaise, 9616000);
  assert.equal(below.totals.deliveryDays, 6, "transit 2 + replenishment wait 4");
  const above = exec(local, "calculate_quotation", {
    lines: [{ sku: "TS-PER-001", quantity: 160 }],
    zoneId: "metro",
  });
  assert.equal(above.totals.subtotalPaise, 10230400);
  assert.equal(above.totals.deliveryPaise, 0, "free at/above threshold");
  assert.equal(above.totals.totalExGstPaise, 10230400);
});

test("pending totals stay null: missing zone and unknown replenishment", () => {
  const noZone = exec(local, "calculate_quotation", {
    lines: [{ sku: "TS-PER-001", quantity: 5 }],
  });
  assert.equal(noZone.zoneId, null);
  assert.equal(noZone.totals.deliveryPaise, null);
  assert.equal(noZone.totals.delivery, null);
  assert.equal(noZone.totals.totalExGstPaise, null, "pending total is null, never presented as zero");
  assert.equal(noZone.totals.deliveryDays, null);
  const unknown = exec(local, "calculate_quotation", {
    lines: [{ sku: "TS-LAP-008", quantity: 1 }],
    zoneId: "metro",
  });
  assert.equal(unknown.totals.deliveryPaise, 0, "Rs.138,000 subtotal is over the free-delivery threshold");
  assert.equal(unknown.totals.deliveryDays, null, "unknown replenishment makes days unavailable");
  const estimate = exec(local, "estimate_delivery", {
    zoneId: "metro",
    lines: [{ sku: "TS-LAP-008", quantity: 1 }],
  });
  assert.equal(estimate.deliveryDays, null);
  const zoneOnly = exec(local, "estimate_delivery", { zoneId: "national" });
  assert.equal(zoneOnly.linesProvided, false);
  assert.equal(zoneOnly.feePaise, 95000);
  assert.equal(zoneOnly.transitDays, 7);
});

test("invalid inputs refused with site reason and no state change", () => {
  const before = stateOf();
  const badSku = exec(local, "calculate_quotation", {
    lines: [{ sku: "NOPE-999", quantity: 1 }],
    zoneId: "metro",
  });
  assert.equal(badSku.ok, false);
  assert.equal(badSku.field, "lines");
  const badPack = exec(local, "calculate_quotation", {
    lines: [{ sku: "TS-PER-001", quantity: 7 }],
    zoneId: "metro",
  });
  assert.equal(badPack.ok, false);
  assert.match(badPack.reason, /multiples of 5/);
  const fractional = exec(local, "calculate_quotation", {
    lines: [{ sku: "TS-PER-001", quantity: 2.5 }],
  });
  assert.equal(fractional.ok, false);
  const dup = exec(local, "calculate_quotation", {
    lines: [
      { sku: "TS-PER-001", quantity: 5 },
      { sku: "TS-PER-001", quantity: 5 },
    ],
  });
  assert.equal(dup.ok, false);
  const badAdd = exec(local, "add_to_quote", { sku: "TS-PER-001", quantity: 0 });
  assert.equal(badAdd.ok, false);
  assert.equal(badAdd.field, "quantity");
  const badQtyType = exec(local, "add_to_quote", { sku: "TS-PER-001", quantity: "5" });
  assert.equal(badQtyType.ok, false);
  const badZone = exec(local, "set_delivery_zone", { zoneId: "nowhere" });
  assert.equal(badZone.ok, false);
  assert.equal(badZone.field, "zoneId");
  const after = stateOf();
  assert.equal(after.revision, before.revision, "refusals must not change revision");
  assert.deepEqual(after.quote.totals, before.quote.totals);
});

test("reads leave page state unchanged", () => {
  const before = stateOf();
  exec(local, "search_products", { query: "laptop" });
  exec(local, "get_product_details", { sku: "TS-PER-001" });
  exec(local, "check_availability", { sku: "TS-LAP-001", quantity: 5 });
  exec(local, "compare_products", { skus: ["TS-LAP-001", "TS-LAP-002"] });
  exec(local, "check_compatibility", { productSku: "TS-MEM-001", hostSku: "TS-LAP-001" });
  exec(local, "calculate_quotation", { lines: [{ sku: "TS-PER-001", quantity: 10 }], zoneId: "metro" });
  exec(local, "estimate_delivery", { zoneId: "regional" });
  const after = stateOf();
  assert.equal(after.revision, before.revision);
});

test("writes update shared draft with cumulative limits and revision consistency", () => {
  const v0 = stateOf().revision;
  const added = exec(local, "add_to_quote", { sku: "TS-PER-001", quantity: 995 });
  assert.equal(added.ok, true);
  assert.equal(added.revision, v0 + 1);
  const over = exec(local, "add_to_quote", { sku: "TS-PER-001", quantity: 10 });
  assert.equal(over.ok, false, "cumulative maximum enforced");
  assert.equal(stateOf().revision, added.revision, "refused add changes nothing");
  assert.equal(stateOf().lines[0].quantity, 995);
  const toMax = exec(local, "add_to_quote", { sku: "TS-PER-001", quantity: 5 });
  assert.equal(toMax.ok, true);
  assert.equal(stateOf().lines[0].quantity, 1000);
  const atMax = exec(local, "add_to_quote", { sku: "TS-PER-001", quantity: 5 });
  assert.equal(atMax.ok, false);
  const set = exec(local, "set_quote_quantity", { sku: "TS-PER-001", quantity: 10 });
  assert.equal(set.ok, true);
  assert.equal(set.quote.lines[0].netPaise, 681100, "2% tier at qty 10");
  const zoned = exec(local, "set_delivery_zone", { zoneId: "metro" });
  assert.equal(zoned.ok, true);
  assert.equal(stateOf().zoneId, "metro");
  assert.equal(stateOf().quote.totals.deliveryDays, 2, "in-stock: transit only");
  exec(local, "set_quote_quantity", { sku: "TS-PER-001", quantity: 0 });
  assert.equal(stateOf().lines.length, 0, "qty 0 removes the line");
});

test("bridge calculation is isolated from local visitor state", () => {
  exec(local, "add_to_quote", { sku: "TS-DOC-001", quantity: 2 });
  const before = stateOf();
  const bridged = exec(bridge, "calculate_quotation", {
    lines: [{ sku: "TS-PER-001", quantity: 10 }],
    zoneId: "metro",
  });
  assert.equal(bridged.totals.totalExGstPaise, 706100, "681100 + 25000 metro fee");
  const bridgedSearch = exec(bridge, "search_products", { query: "keyboard" });
  assert.ok(bridgedSearch.products.some((p) => p.sku === "TS-PER-001"));
  const after = stateOf();
  assert.equal(after.revision, before.revision, "bridge reads must not touch local state");
  assert.equal(after.lines[0].sku, "TS-DOC-001");
  exec(local, "set_quote_quantity", { sku: "TS-DOC-001", quantity: 0 });
});

test("no enquiry or visitor-private data in action responses", () => {
  const stateJson = JSON.stringify(stateOf()).toLowerCase();
  assert.ok(!stateJson.includes("enquiry"), "no enquiry data in state");
  assert.ok(!stateJson.includes("@"), "no email-like strings in state");
  const bridged = exec(bridge, "search_products", { query: "laptop" });
  assert.ok(!("revision" in bridged), "bridge responses carry no visitor revision");
  assert.ok(!JSON.stringify(bridged).toLowerCase().includes("enquiry"));
});
