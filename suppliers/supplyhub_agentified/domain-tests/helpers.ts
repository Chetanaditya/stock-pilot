import assert from 'node:assert/strict'
import type { Result } from '../src/domain/types.ts'

export function value<T>(result:Result<T>):T {
  assert.ok(result.ok,result.ok ? '' : result.reason)
  return result.data
}
export const paper = 'SH-PP-001'
export const line = (sku:string,quantityPacks:number)=>({sku,quantityPacks})
