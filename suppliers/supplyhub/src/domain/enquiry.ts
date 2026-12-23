import { fail, record, success } from './types.ts'
import type { Draft } from './storage.ts'

function text(value:unknown,max:number) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
}
export function enquiryErrors(fields:Record<string,unknown>) {
  const errors:Record<string,string> = {}
  if (!text(fields.name,100)) errors.name = 'Enter a contact name up to 100 characters.'
  if (!text(fields.organization,150)) errors.organization = 'Enter an organization up to 150 characters.'
  if (typeof fields.email !== 'string' || fields.email.length > 254 ||
      !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(fields.email))
    errors.email = 'Provide a valid email address.'
  if (fields.phone !== undefined && fields.phone !== '' &&
      (typeof fields.phone !== 'string' || !/^\+?[0-9]{7,15}$/.test(fields.phone)))
    errors.phone = 'Use 7–15 phone digits with an optional leading +.'
  if (fields.notes !== undefined && (typeof fields.notes !== 'string' || fields.notes.length > 2000))
    errors.notes = 'Use up to 2,000 characters for notes.'
  return errors
}
export function validateEnquiry(draft:Draft,fields:unknown) {
  if (!draft.lines.length || !draft.zoneId)
    return fail('INCOMPLETE_DRAFT','Add products and select a delivery zone.')
  const first = Object.values(enquiryErrors(record(fields) ? fields : {}))[0]
  if (first) return fail('INVALID_ENQUIRY',first)
  return success({revision:draft.revision, transmitted:false, orderPlaced:false,
    message:'Your demonstration enquiry is valid. No enquiry has been transmitted and no order has been placed.'})
}
