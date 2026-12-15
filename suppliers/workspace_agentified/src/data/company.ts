import type { DeliveryZone } from "../domain/types.js";

/**
 * Single source for company facts and delivery regions.
 * All values are illustrative demonstration data, not real offers.
 */

export const DEMO_NOTICE =
  "Illustrative demonstration data — shown for evaluation only and not a real supplier offer.";

export const GST_NOTICE =
  "All prices exclude GST. GST is subject to final confirmation on quotation; no GST rate is assumed in any total shown here.";

export const COMPANY = {
  name: "WorkSpace",
  tagline: "Office furniture for growing teams",
  baseCity: "Hyderabad, Telangana",
  email: "hello@workspace.example",
  phone: "+91 40 0000 0000",
  hours: "Mon–Sat, 9:30 AM – 6:30 PM IST",
} as const;

export const DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: "hyderabad-metro",
    label: "Hyderabad Metro",
    detail: "Hyderabad and Secunderabad urban delivery",
    baseFeeInr: 1499,
    minDays: 1,
    maxDays: 3,
    freeDeliveryAboveInr: 99999,
  },
  {
    id: "telangana-neighbouring",
    label: "Telangana & neighbouring states",
    detail: "Telangana districts and neighbouring-state towns",
    baseFeeInr: 3499,
    minDays: 3,
    maxDays: 6,
    freeDeliveryAboveInr: 199999,
  },
  {
    id: "rest-of-india",
    label: "Rest of India",
    detail: "Other Indian destinations via freight partners",
    baseFeeInr: 5999,
    minDays: 5,
    maxDays: 10,
    freeDeliveryAboveInr: null,
  },
];

export const DEFAULT_ZONE_ID = DELIVERY_ZONES[0].id;
