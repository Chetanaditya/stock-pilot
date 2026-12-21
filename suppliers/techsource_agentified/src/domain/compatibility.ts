import type { Product } from './types.ts'

export interface Compatibility {
  status: 'compatible' | 'incompatible' | 'unverified'
  reason: string
}

// Evidence is scoped to an explicit qualification or a direct video connection.
export function checkCompatibility(a: Product, b: Product): Compatibility {
  for (const [source, target] of [[a, b], [b, a]] as const) {
    if (source.qualifiedHosts?.includes(target.sku)) {
      return { status: 'compatible', reason: `${source.sku} is explicitly qualified for ${target.sku} in the demo catalogue.` }
    }
    if (target.category !== 'monitors' || !('videoOutput' in source.specs)) continue
    const output = source.specs.videoOutput
    const input = target.specs.videoInput
    if (output === 'None' || output !== input) {
      return { status: 'incompatible', reason: `Direct video only: output ${output}, input ${input}. No adapter assumed.` }
    }
  }
  return { status: 'unverified', reason: 'No recorded qualification. A matching connector alone does not confirm operation.' }
}
