/**
 * Adapted contract tests (approved deviation from the template DOM-stub tests:
 * this page is React, which cannot mount under the stub document, so these
 * tests exercise the built entry modules through the runtime's registry
 * contract in Node, plus manifest/network consistency. Browser checks cover
 * page-visible effects.)
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// Tests live at <copy>/tests (imports ../dist/*) and are also copied to
// <copy>/dist/tests (imports ../*). Support both locations.
const distDir = existsSync(join(here, "..", "dist", "agent-manifest.json"))
  ? join(here, "..", "dist")
  : here;

const manifest = JSON.parse(readFileSync(join(distDir, "agent-manifest.json"), "utf8"));
const network = JSON.parse(readFileSync(join(distDir, "workspace_assistant.network.json"), "utf8"));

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
const stateOf = () => exec(local, "get_workspace_state", {});

test("manifest agentTools match registered local actions exactly", () => {
  assert.deepEqual(
    [...local.keys()].sort(),
    [...manifest.actions.agentTools].sort(),
  );
  for (const def of local.values()) {
    assert.ok(def.effect === "read" || def.effect === "write", `${def.name} effect`);
    assert.notEqual(def.availability, "bridge", `${def.name} must be local-only`);
  }
  assert.ok(!local.has("save_local_enquiry_draft"), "enquiry action deferred from v1");
  assert.equal(manifest.networks[0].name, "workspace_assistant");
  assert.equal(manifest.networks[0].front_man, "workspace_assistant");
  assert.ok(
    Array.isArray(network.tools) && network.tools.some((t) => t.name === "workspace_assistant"),
    "front agent present in generated network",
  );
});

test("bridge shares only the five public reads, exact test origins, no wildcard", () => {
  assert.deepEqual(
    [...bridge.keys()].sort(),
    ["calculate_bulk_quotation", "check_availability", "estimate_delivery", "get_product_details", "search_products"],
  );
  for (const def of bridge.values()) {
    assert.equal(def.effect, "read", def.name);
    assert.equal(def.availability, "bridge", def.name);
    assert.deepEqual(def.callerOrigins, ["http://localhost:8080"], def.name);
    assert.ok(!def.callerOrigins.includes("*"), def.name);
  }
  assert.ok(!bridge.has("get_workspace_state"), "visitor state never crosses the bridge");
  assert.ok(!bridge.has("add_to_quote"), "no writes through the bridge");
});

test("search_products finds by token/SKU and excludes backorder when asked", () => {
  const mesh = exec(local, "search_products", { query: "mesh chair" });
  assert.ok(mesh.products.some((p) => p.id === "WS-CHAIR-001"), "ErgoMesh Pro found");
  const sku = exec(local, "search_products", { query: "WS-DESK-001" });
  assert.equal(sku.count, 1);
  const inStock = exec(local, "search_products", { inStockOnly: true });
  assert.ok(inStock.products.every((p) => p.stockQuantity > 0));
  assert.ok(!inStock.products.some((p) => p.id === "WS-DESK-004"));
});

test("get_product_details tier unit prices match hand calculations", () => {
  const d = exec(local, "get_product_details", { productId: "WS-DESK-001" });
  // ₹38,999 list; tiers 10+ 6% -> 36659, 25+ 10% -> 35099, 50+ 14% -> 33539
  assert.deepEqual(d.tiers.map((t) => t.unitPriceInr), [38999, 36659, 35099, 33539]);
  assert.equal(d.availability.status, "in-stock");
  assert.ok(d.specifications.length >= 4);
});

test("check_availability covers low-stock and backorder fulfilment", () => {
  const low = exec(local, "check_availability", { productId: "WS-CHAIR-002" });
  assert.equal(low.data.status, "low-stock"); // 7 units
  const back = exec(local, "check_availability", { productId: "WS-DESK-004", quantity: 3 });
  assert.equal(back.data.status, "backorder");
  assert.equal(back.data.fulfilment, "backorder");
  assert.equal(back.data.leadTimeDays, 21);
});

test("calculate_bulk_quotation tier boundaries 9/10/25/50", () => {
  const unitAt = (qty) =>
    exec(local, "calculate_bulk_quotation", {
      lines: [{ productId: "WS-DESK-001", quantity: qty }],
      zoneId: "hyderabad-metro",
    }).lines[0].unitPriceInr;
  assert.equal(unitAt(9), 38999);
  assert.equal(unitAt(10), 36659);
  assert.equal(unitAt(25), 35099);
  assert.equal(unitAt(50), 33539);
});

test("quotation hand totals and delivery thresholds (both sides)", () => {
  // 10 × ₹4,999 at 8% tier -> unit 4599, net 45990, discount 4000; metro fee 1499
  const chairs = exec(local, "calculate_bulk_quotation", {
    lines: [{ productId: "WS-CHAIR-003", quantity: 10 }],
    zoneId: "hyderabad-metro",
  });
  assert.equal(chairs.totals.subtotalInr, 45990);
  assert.equal(chairs.totals.bulkDiscountInr, 4000);
  assert.equal(chairs.totals.deliveryFeeInr, 1499);
  assert.equal(chairs.totals.totalExclGstInr, 47489);

  // ₹114,999 >= metro free threshold 99,999 -> free; < neighbouring 199,999 -> fee applies
  const big = { lines: [{ productId: "WS-WS-006T", quantity: 1 }] };
  const metro = exec(local, "calculate_bulk_quotation", { ...big, zoneId: "hyderabad-metro" });
  assert.equal(metro.totals.deliveryFree, true);
  assert.equal(metro.totals.totalExclGstInr, 114999);
  const neigh = exec(local, "calculate_bulk_quotation", { ...big, zoneId: "telangana-neighbouring" });
  assert.equal(neigh.totals.deliveryFeeInr, 3499);
  assert.equal(neigh.totals.totalExclGstInr, 118498);
  assert.equal(neigh.totals.deliveryMinDays, 3);
  assert.equal(neigh.totals.deliveryMaxDays, 6);

  const small = exec(local, "estimate_delivery", {
    zoneId: "rest-of-india",
    lines: [{ productId: "WS-DESK-002", quantity: 1 }],
  });
  assert.equal(small.deliveryFeeInr, 5999);
  assert.equal(small.deliveryMinDays, 5);
  assert.equal(small.deliveryMaxDays, 10);
});

test("invalid inputs refused with site reason and no state change", () => {
  const before = stateOf();
  const badQty = exec(local, "calculate_bulk_quotation", {
    lines: [{ productId: "WS-DESK-001", quantity: 501 }],
    zoneId: "hyderabad-metro",
  });
  assert.equal(badQty.ok, false);
  assert.equal(badQty.field, "lines");
  const badSku = exec(local, "calculate_bulk_quotation", {
    lines: [{ productId: "NOPE-999", quantity: 1 }],
    zoneId: "hyderabad-metro",
  });
  assert.equal(badSku.ok, false);
  const badAdd = exec(local, "add_to_quote", { productId: "WS-DESK-002", quantity: 0 });
  assert.equal(badAdd.ok, false);
  assert.equal(badAdd.field, "quantity");
  const after = stateOf();
  assert.equal(after.version, before.version, "refusals must not change version");
  assert.deepEqual(after.quote.totals, before.quote.totals);
});

test("reads leave page state unchanged", () => {
  const before = stateOf();
  exec(local, "search_products", { query: "desk" });
  exec(local, "get_product_details", { productId: "WS-CHAIR-001" });
  exec(local, "check_availability", { productId: "WS-CHAIR-001", quantity: 5 });
  exec(local, "calculate_bulk_quotation", {
    lines: [{ productId: "WS-CHAIR-001", quantity: 2 }],
    zoneId: "rest-of-india",
  });
  exec(local, "estimate_delivery", { zoneId: "hyderabad-metro" });
  const after = stateOf();
  assert.equal(after.version, before.version);
});

test("writes update the shared quotation state and version", () => {
  const v0 = stateOf().version;
  const added = exec(local, "add_to_quote", { productId: "WS-CHAIR-003", quantity: 2 });
  assert.equal(added.ok, true);
  assert.equal(added.version, v0 + 1);
  let state = stateOf();
  assert.equal(state.quote.lines.length, 1);
  assert.equal(state.quote.lines[0].quantity, 2);

  const set = exec(local, "set_quote_quantity", { productId: "WS-CHAIR-003", quantity: 10 });
  assert.equal(set.ok, true);
  assert.equal(set.totals.subtotalInr, 45990, "tier applies at qty 10");

  const zoned = exec(local, "set_delivery_zone", { zoneId: "telangana-neighbouring" });
  assert.equal(zoned.ok, true);
  assert.equal(stateOf().zoneId, "telangana-neighbouring");

  exec(local, "set_quote_quantity", { productId: "WS-CHAIR-003", quantity: 0 });
  assert.equal(stateOf().quote.lines.length, 0, "qty 0 removes the line");
});

test("bridge calculation is isolated from local visitor state", () => {
  exec(local, "add_to_quote", { productId: "WS-DESK-002", quantity: 3 });
  const before = stateOf();
  const bridged = exec(bridge, "calculate_bulk_quotation", {
    lines: [{ productId: "WS-CHAIR-001", quantity: 4 }],
    zoneId: "hyderabad-metro",
  });
  assert.ok(bridged.totals.totalExclGstInr > 0);
  const bridgedSearch = exec(bridge, "search_products", { query: "locker" });
  assert.ok(bridgedSearch.products.some((p) => p.id === "WS-STOR-003"));
  const after = stateOf();
  assert.equal(after.version, before.version, "bridge reads must not touch local state");
  assert.equal(after.quote.lines[0].productId, "WS-DESK-002");
  exec(local, "set_quote_quantity", { productId: "WS-DESK-002", quantity: 0 });
});

test("no private enquiry data in any receipt", () => {
  const state = stateOf();
  assert.ok(!("email" in (state.latestEnquiry ?? {})), "latestEnquiry carries no email");
  assert.ok(!("phone" in (state.latestEnquiry ?? {})), "latestEnquiry carries no phone");
  const bridged = exec(bridge, "search_products", { query: "desk" });
  assert.ok(!JSON.stringify(bridged).includes("latestEnquiry"));
  assert.ok(!JSON.stringify(bridged).includes("enquiryCount"));
});
