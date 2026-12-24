import { calculateQuotation, isZone, type Line, type Zone } from './quotation.ts'
import { integer, record } from './types.ts'

export const key = 'stockpilot.supplyhub.quotation.v1'
export interface StorageAdapter {
  read():string|null
  write(raw:string):void
}
export function memoryStorage(initial:string|null=null):StorageAdapter {
  let value = initial
  return {read:()=>value,write:raw=>{value=raw}}
}
export function browserStorage(storage:Pick<Storage,'getItem'|'setItem'>):StorageAdapter {
  return {read:()=>storage.getItem(key),write:raw=>storage.setItem(key,raw)}
}
export function draft(revision=0,zoneId:Zone|null=null,lines:readonly Line[]=[]) {
  return Object.freeze({schemaVersion:1,catalogueVersion:'sh-v1',revision,zoneId,
    lines:Object.freeze(lines.map(({sku,quantityPacks})=>Object.freeze({sku,quantityPacks})))})
}
export type Draft = ReturnType<typeof draft>

export function restore(raw:string|null):Draft|null {
  if (raw === null) return draft()
  try {
    const d:unknown = JSON.parse(raw)
    if (!record(d) || Object.keys(d).length !== 5 || d.schemaVersion !== 1 ||
        d.catalogueVersion !== 'sh-v1' || !integer(d.revision,0,Number.MAX_SAFE_INTEGER) ||
        !(d.zoneId === null || isZone(d.zoneId)) || !Array.isArray(d.lines) || d.lines.length > 48)
      return null
    if (!d.lines.every(line=>record(line) && Object.keys(line).length === 2 &&
        typeof line.quantityPacks === 'number')) return null
    const result = calculateQuotation(d.lines,d.zoneId)
    if (!result.ok || result.data.lines.length !== d.lines.length) return null
    return draft(d.revision,d.zoneId,result.data.lines)
  } catch {
    return null
  }
}
