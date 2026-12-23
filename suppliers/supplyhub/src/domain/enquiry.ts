import { fail, record, success } from './types.ts'
import type { Draft } from './storage.ts'

function text(value:unknown,max:number) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
}
export function validateEnquiry(draft:Draft,fields:unknown) {
  if (!draft.lines.length || !draft.zoneId)
    return fail('INCOMPLETE_DRAFT','Add products and select a delivery zone.')
  if (!record(fields) || !text(fields.name,100) || !text(fields.organization,150))
    return fail('INVALID_ENQUIRY','Provide a contact name and organization.')
  if (typeof fields.email !== 'string' || fields.email.length > 254 ||
      !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(fields.email))
    return fail('INVALID_ENQUIRY','Provide a valid email address.')
  if (fields.phone !== undefined && fields.phone !== '' &&
      (typeof fields.phone !== 'string' || !/^\+?[0-9]{7,15}$/.test(fields.phone)))
    return fail('INVALID_ENQUIRY','Use 7–15 phone digits with an optional leading +.')
  if (fields.notes !== undefined && (typeof fields.notes !== 'string' || fields.notes.length > 2000))
    return fail('INVALID_ENQUIRY','Use up to 2,000 characters for notes.')
  return success({revision:draft.revision, transmitted:false, orderPlaced:false,
    message:'Your demonstration enquiry is valid. No enquiry has been transmitted and no order has been placed.'})
}
