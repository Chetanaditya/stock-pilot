// Planned taxonomy only. No stock or offers are seeded in Phase 1.
export const categories = [
  'laptops', 'desktops', 'monitors', 'networking', 'storage-memory',
  'peripherals', 'printers-scanners', 'ups-power', 'docks-connectivity',
] as const

export type CategoryId = (typeof categories)[number]
