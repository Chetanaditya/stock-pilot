import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { focusTargetAfterRemoval, resolveQuantityField, type QuantityFieldInput } from '../../src/domain/quantityField.ts'
import { product } from '../fixtures/products.ts'

// Key100 terms: pack 5, minimum 5, maximum 1000.
const terms = product('TS-PER-001').terms
const edit = (committed: number, base: number, text: string | null): QuantityFieldInput =>
  ({ terms, mode: 'edit', committed, base, text })
const add = (committed: number, text: string | null): QuantityFieldInput =>
  ({ terms, mode: 'add', committed, base: committed, text })

test('TS-001 idle edit binds to committed quantity after an external update', () => {
  const field = resolveQuantityField(edit(10, 10, null))
  assert.equal(field.display, '10')
  assert.equal(field.quantity, 10)
  assert.equal(field.conflict, false)
})

test('TS-001 committed change under a dirty edit is a conflict, not a silent overwrite', () => {
  const field = resolveQuantityField(edit(10, 5, '15'))
  assert.equal(field.display, '15')
  assert.equal(field.conflict, true)
  assert.equal(field.error, null)
})

test('TS-001 dirty edit that converges on the new committed quantity is no conflict', () => {
  const field = resolveQuantityField(edit(10, 5, '10'))
  assert.equal(field.conflict, false)
})

test('TS-001 discarding an edit rebinds the field to committed state', () => {
  const field = resolveQuantityField(edit(10, 5, null))
  assert.equal(field.display, '10')
  assert.equal(field.conflict, false)
})

test('TS-002 a valid maximum-size addition projects correctly without error', () => {
  const field = resolveQuantityField(add(0, '1000'))
  assert.equal(field.projectedTotal, 1000)
  assert.equal(field.error, null)
  assert.equal(field.atLimit, false)
})

test('TS-002 post-success state at the maximum shows no validation error', () => {
  const field = resolveQuantityField(add(1000, null))
  assert.equal(field.atLimit, true)
  assert.equal(field.remaining, 0)
  assert.equal(field.error, null)
})

test('TS-002 untouched add near the maximum is not validated hypothetically', () => {
  const field = resolveQuantityField(add(995, null))
  assert.equal(field.error, null)
  assert.equal(field.remaining, 5)
})

test('TS-002 an active addition past the cumulative maximum is rejected inline', () => {
  const field = resolveQuantityField(add(995, '10'))
  assert.equal(field.error, 'Maximum per SKU is 1000 units.')
})

test('TS-002 active additions keep pack and plain-number validation', () => {
  assert.equal(resolveQuantityField(add(0, '7')).error, 'Order in multiples of 5 units.')
  assert.equal(resolveQuantityField(add(0, '2.5')).error, 'Enter a plain unsigned whole number.')
})

test('edit zero means removal without a validation error', () => {
  const field = resolveQuantityField(edit(5, 5, '0'))
  assert.equal(field.remove, true)
  assert.equal(field.error, null)
})

test('preview validity follows the projected line total', () => {
  assert.equal(resolveQuantityField(add(0, '1000')).previewValid, true)
  assert.equal(resolveQuantityField(add(1000, null)).previewValid, false)
  assert.equal(resolveQuantityField(add(995, null)).previewValid, true)
  assert.equal(resolveQuantityField(edit(5, 5, '0')).previewValid, false)
  assert.equal(resolveQuantityField(edit(5, 5, '7')).previewValid, false)
})

test('TS-003 removal focus targets the neighbouring line or the dialog close button', () => {
  assert.equal(focusTargetAfterRemoval(0, 0), null)
  assert.equal(focusTargetAfterRemoval(2, 0), 0)
  assert.equal(focusTargetAfterRemoval(2, 1), 1)
  assert.equal(focusTargetAfterRemoval(1, 1), 0)
  assert.equal(focusTargetAfterRemoval(3, 9), 2)
})

test('TS-001 a removal edit under an external change conflicts instead of deleting silently', () => {
  const field = resolveQuantityField(edit(10, 5, '0'))
  assert.equal(field.remove, true)
  assert.equal(field.conflict, true)
})

test('TS-001 idle edit at the maximum shows the committed quantity without error', () => {
  const field = resolveQuantityField(edit(1000, 1000, null))
  assert.equal(field.display, '1000')
  assert.equal(field.error, null)
  assert.equal(field.conflict, false)
})

test('TS-002 a dirty add field at the committed maximum is at-limit without a validation error', () => {
  const field = resolveQuantityField(add(1000, '5'))
  assert.equal(field.atLimit, true)
  assert.equal(field.error, null)
  assert.equal(field.remaining, 0)
})

test('TS-004 header reflows to two rows before labels become too narrow and never splits words', () => {
  const css = readFileSync(new URL('../../src/styles/base.css', import.meta.url), 'utf8')
  const tablet = /@media\(max-width:1024px\)\{[^}]*\.ts-bar\{flex-wrap:wrap[^}]*\}\.ts-bar nav\{order:3/.exec(css)
  assert.ok(tablet, 'two-row header breakpoint at 1024px')
  assert.match(css, /\.ts-brand,\.ts-bar nav a,\.ts-bar nav button,\.ts-quote-button \{white-space:nowrap\}/)
})
