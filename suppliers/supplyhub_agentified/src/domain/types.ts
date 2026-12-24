export const categories = Object.freeze({
  ST: 'Stationery and writing instruments',
  PP: 'Paper and printing supplies',
  FO: 'Filing and organization',
  HK: 'Housekeeping supplies',
  PA: 'Pantry essentials',
  PM: 'Packaging and mailing supplies',
})
export type Category = keyof typeof categories
export type Basis = 'employeeDay' | 'employeeMonth' | 'binDay' | 'serving' | 'shipment' | 'direct'
export interface Product {
  readonly sku: string
  readonly name: string
  readonly category: Category
  readonly unit: string
  readonly unitsPerPack: number
  readonly packsPerCase: number
  readonly packPaise: number
  readonly specs: Readonly<Record<string, string>>
  readonly availablePacks: number
  readonly replenishmentDays: number | null
  readonly profile: Readonly<{basis: Basis; units: number; per: number}>
}
export type Failure = {ok:false; code:string; reason:string}
export type Result<T> = {ok:true; data:T} | Failure
export function fail(code:string, reason:string): Failure {
  return {ok:false, code, reason}
}
export function success<T>(data:T): {ok:true; data:T} {
  return {ok:true, data}
}
export function record(value:unknown): value is Record<string,unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
export function integer(value:unknown, min:number, max:number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}
export const MAX_PACKS = 999
export const money = Object.freeze({currency:'INR', gstIncluded:false} as const)
