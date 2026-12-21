import type { CategoryId } from './categories.ts'
import type { Product, Sku, Specs } from '../domain/types.ts'
import { validateCatalogue } from '../domain/validation.ts'

// Fictional series and part numbers. IDs are assigned explicitly, independent of row order.
// Row arguments after the model: list INR, on hand, replenishment days, specifications.
function series<C extends CategoryId>(category: C, name: string, months: number, pack = 1) {
  return (sku: Sku, model: string, rupees: number, onHand: number,
    replenishmentDays: number | null, specs: Specs<C>, qualifiedHosts?: readonly Sku[]) => ({
    demonstration: true,
    sku, category, name: name + ' ' + model, model, brand: 'CircuitVale Demo',
    manufacturerPartNumber: 'CV-' + model,
    inventory: Object.freeze({ onHand, replenishmentDays }),
    warranty: Object.freeze({ months, coverage: months >= 36 ? 'on-site' : 'return-to-base' }),
    terms: Object.freeze({
      unitPaise: rupees * 100, minimum: pack, pack, maximum: pack === 1 ? 200 : 1000,
    }),
    specs: Object.freeze(specs),
    ...(qualifiedHosts ? { qualifiedHosts: Object.freeze(qualifiedHosts) } : {}),
  } as const)
}

const laptop = series('laptops', 'Business laptop', 36)
const desktop = series('desktops', 'Desktop', 36)
const monitor = series('monitors', 'Monitor', 36)
const network = series('networking', 'Network equipment', 24)
const component = series('storage-memory', 'System component', 24)
const peripheral = series('peripherals', 'Peripheral', 12, 5)
const office = series('printers-scanners', 'Document equipment', 24)
const ups = series('ups-power', 'UPS', 24)
const dock = series('docks-connectivity', 'Connectivity', 12, 2)

function computer(cpu: string, ramGB: number, storageGB: number, videoOutput: string) {
  return { cpu, ramGB, storageGB, videoOutput }
}

function panel(screenInches: number, widthPx: number, heightPx: number, refreshHz: number, videoInput: string) {
  return { screenInches, widthPx, heightPx, refreshHz, videoInput }
}

export const catalogue: readonly Product[] = Object.freeze([
  laptop('TS-LAP-001', 'Air14-A', 42500, 18, 7, { ...computer('Nova 3', 8, 256, 'HDMI'), screenInches: 14 }),
  laptop('TS-LAP-002', 'Air14-B', 52900, 24, 7, { ...computer('Nova 5', 16, 512, 'HDMI'), screenInches: 14 }),
  laptop('TS-LAP-003', 'Air15-C', 55900, 0, 12, { ...computer('Nova 5', 16, 512, 'HDMI'), screenInches: 15.6 }),
  laptop('TS-LAP-004', 'Edge13-A', 66500, 9, 14, { ...computer('Nova 5', 16, 1024, 'USB-C DP'), screenInches: 13.3 }),
  laptop('TS-LAP-005', 'Edge14-B', 74900, 14, 10, { ...computer('Nova 7', 16, 1024, 'USB-C DP'), screenInches: 14 }),
  laptop('TS-LAP-006', 'Edge14-C', 83900, 6, 14, { ...computer('Nova 7', 32, 1024, 'USB-C DP'), screenInches: 14 }),
  laptop('TS-LAP-007', 'Forge16-A', 102000, 4, null, { ...computer('Nova 7', 32, 2048, 'HDMI'), screenInches: 16 }),
  laptop('TS-LAP-008', 'Forge16-B', 138000, 0, null, { ...computer('Nova 9', 64, 2048, 'HDMI'), screenInches: 16 }),

  desktop('TS-DES-001', 'Cube3', 27900, 30, 5, { ...computer('Nova 3', 8, 256, 'HDMI'), formFactor: 'Mini' }),
  desktop('TS-DES-002', 'Cube5', 38900, 15, 7, { ...computer('Nova 5', 16, 512, 'HDMI'), formFactor: 'Mini' }),
  desktop('TS-DES-003', 'Desk5', 41900, 22, 7, { ...computer('Nova 5', 16, 1024, 'DisplayPort'), formFactor: 'SFF' }),
  desktop('TS-DES-004', 'Desk7', 57900, 12, 9, { ...computer('Nova 7', 32, 1024, 'DisplayPort'), formFactor: 'SFF' }),
  desktop('TS-DES-005', 'Tower7', 81800, 3, 15, { ...computer('Nova 7', 32, 2048, 'DisplayPort'), formFactor: 'Tower' }),
  desktop('TS-DES-006', 'Tower9', 124000, 0, 21, { ...computer('Nova 9', 64, 4096, 'DisplayPort'), formFactor: 'Tower' }),

  monitor('TS-MON-001', 'View22', 8900, 40, 6, panel(21.5, 1920, 1080, 60, 'HDMI')),
  monitor('TS-MON-002', 'View24', 10900, 20, 7, panel(24, 1920, 1080, 75, 'HDMI')),
  monitor('TS-MON-003', 'View27', 13500, 16, 7, panel(27, 1920, 1080, 75, 'HDMI')),
  monitor('TS-MON-004', 'Sharp27', 21800, 8, 10, panel(27, 2560, 1440, 100, 'DisplayPort')),
  monitor('TS-MON-005', 'Sharp32', 32000, 5, 14, panel(32, 3840, 2160, 60, 'DisplayPort')),
  monitor('TS-MON-006', 'Wide34', 38900, 0, null, panel(34, 3440, 1440, 100, 'USB-C DP')),

  network('TS-NET-001', 'Route4', 4800, 21, 4, { kind: 'Router', ports: 4, speedMbps: 1000, poeW: 0 }),
  network('TS-NET-002', 'Link8', 2500, 36, 5, { kind: 'Switch', ports: 8, speedMbps: 1000, poeW: 0 }),
  network('TS-NET-003', 'Link16P', 12900, 16, 9, { kind: 'Switch', ports: 16, speedMbps: 1000, poeW: 120 }),
  network('TS-NET-004', 'Link24P', 25500, 6, 12, { kind: 'Switch', ports: 24, speedMbps: 1000, poeW: 240 }),
  network('TS-NET-005', 'Link48X', 68900, 0, 21, { kind: 'Switch', ports: 48, speedMbps: 2500, poeW: 480 }),
  network('TS-NET-006', 'Wave6', 7900, 13, 8, { kind: 'Access point', ports: 1, speedMbps: 2500, poeW: 0 }),

  component('TS-STO-001', 'Flash512', 3590, 42, 4, { kind: 'SSD', capacityGB: 512, connector: 'SATA', formFactor: '2.5 inch' }),
  component('TS-STO-002', 'Flash1T', 6790, 31, 5, { kind: 'SSD', capacityGB: 1024, connector: 'NVMe', formFactor: 'M.2 2280' }, ['TS-DES-005']),
  component('TS-STO-003', 'Flash2T', 11790, 7, 10, { kind: 'SSD', capacityGB: 2048, connector: 'NVMe', formFactor: 'M.2 2280' }),
  component('TS-MEM-001', 'Core8', 1650, 28, 7, { kind: 'RAM', capacityGB: 8, connector: 'DDR4', formFactor: 'SO-DIMM' }, ['TS-LAP-001']),
  component('TS-MEM-002', 'Core16', 3690, 14, 8, { kind: 'RAM', capacityGB: 16, connector: 'DDR5', formFactor: 'DIMM' }, ['TS-DES-005']),
  component('TS-MEM-003', 'Core32', 7290, 0, null, { kind: 'RAM', capacityGB: 32, connector: 'DDR5', formFactor: 'SO-DIMM' }),

  peripheral('TS-PER-001', 'Key100', 695, 100, 4, { kind: 'Keyboard', connector: 'USB-A' }),
  peripheral('TS-PER-002', 'Point20', 449, 75, 4, { kind: 'Mouse', connector: 'USB-A' }),
  peripheral('TS-PER-003', 'Point40', 999, 40, 6, { kind: 'Mouse', connector: 'Bluetooth' }),
  peripheral('TS-PER-004', 'MeetHD', 2250, 25, 7, { kind: 'Webcam', connector: 'USB-A' }),
  peripheral('TS-PER-005', 'Call50', 1590, 15, 5, { kind: 'Headset', connector: 'USB-C' }),
  peripheral('TS-PER-006', 'Key200', 1850, 0, 10, { kind: 'Keyboard', connector: 'Bluetooth' }),

  office('TS-PRN-001', 'Print24', 12990, 10, 8, { kind: 'Mono laser printer', pagesPerMinute: 24, connector: 'USB' }),
  office('TS-PRN-002', 'Print38', 22900, 7, 9, { kind: 'Mono laser printer', pagesPerMinute: 38, connector: 'Ethernet' }),
  office('TS-PRN-003', 'Colour28', 39800, 3, 14, { kind: 'Colour multifunction printer', pagesPerMinute: 28, connector: 'Ethernet' }),
  office('TS-PRN-004', 'Scan40', 28500, 4, null, { kind: 'Scanner', pagesPerMinute: 40, connector: 'USB' }),

  ups('TS-UPS-001', 'Guard600', 3390, 21, 6, { ratingVA: 600, outputW: 360 }),
  ups('TS-UPS-002', 'Guard1000', 6490, 18, 9, { ratingVA: 1000, outputW: 600 }),
  ups('TS-UPS-003', 'Guard1500', 10200, 9, 12, { ratingVA: 1500, outputW: 900 }),
  ups('TS-UPS-004', 'Guard3000', 34500, 0, 18, { ratingVA: 3000, outputW: 2700 }),

  dock('TS-DOC-001', 'Hub4', 1190, 32, 6, { kind: 'Hub', host: 'USB-C', videoOutput: 'None', chargingW: 0 }),
  dock('TS-DOC-002', 'CastHD', 1590, 24, 6, { kind: 'Adapter', host: 'USB-C DP', videoOutput: 'HDMI', chargingW: 0 }),
  dock('TS-DOC-003', 'Port65', 5350, 14, 8, { kind: 'Dock', host: 'USB-C DP', videoOutput: 'HDMI', chargingW: 65 }, ['TS-LAP-004']),
  dock('TS-DOC-004', 'Port100', 9300, 6, 14, { kind: 'Dock', host: 'USB-C DP', videoOutput: 'DisplayPort', chargingW: 100 }, ['TS-LAP-005']),
].map(item => Object.freeze(item)))

validateCatalogue(catalogue)
