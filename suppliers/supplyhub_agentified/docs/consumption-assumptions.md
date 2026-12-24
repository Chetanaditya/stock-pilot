# Consumption planning

These assumptions are fictional planning inputs, not measured benchmarks. Supply the participating population or activity count. Use whole product units, including ml or g. All profiles can override their rate using units per group of events. Neither estimates nor catalogue stock verify the buyer's physical inventory.

The storefront requests monthly counts for servings, shipments and direct requirements. It sets monthlyActivity to true so these counts are multiplied by the selected months before applying usage and safety stock. The table below describes the service defaults when that flag is omitted. Working days apply only to employee-day and bin-day profiles.

| Basis | Event count | Default rates |
|---|---|---|
| employeeDay | Participating employees × days × months | A4 reams and coloured sheets 5 sheets, towels 3 sheets, handwash 5 ml, tea 1 bag, cups 2 |
| employeeMonth | Employees × months | Blue or black ball pens 1, sticky notes 1 pad |
| binDay | Bins × days × months | 1 liner |
| serving | Servings across the period | Coffee 2 g |
| shipment | Shipments across the period | 1 carton or shipping label, tape 1 roll per 50 shipments |
| direct | Required units across the period | Other products use one unit per count |

Defaults are 22 working days, one month, 10% safety and zero usable units on hand. Set safety to zero for exact direct demand. Use 1–100,000 people or events, 1–31 days, 1–12 months, rate numerator and denominator each 1–10,000, 0–100% safety and 0–1 billion existing units. All inputs must be integers. Leave irrelevant period fields at defaults. Serving, shipment and direct counts already cover the full period.

1. Keep base demand as the ratio of events × units to per.
2. Apply safety to the ratio before taking the ceiling to whole units.
3. Subtract existing units, with zero as the minimum.
4. Round up to whole packs and show surplus relative to net demand.
5. Report complete cases, loose packs and the separate demonstration stock result. A zero requirement has zero cost and no stock request. Above 999 packs return the full demand, a bulk enquiry flag and no price. Estimates never modify drafts.

Example for 50 employees using five A4 sheets daily over 22 days gives 5,500 sheets, or 6,050 after safety. Thirteen packs provide 6,500 sheets with 450 surplus. Costs are merchandise only, excluding GST. Calculate a zoned quotation separately for delivery.
