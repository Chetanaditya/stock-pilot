export const zones = [
  { id: 'metro', feePaise: 25000, transitDays: 2 },
  { id: 'regional', feePaise: 50000, transitDays: 4 },
  { id: 'national', feePaise: 95000, transitDays: 7 },
] as const

export const freeDeliveryFromPaise = 10_000_000
export const findZone = (id: string) => zones.find(zone => zone.id === id)
