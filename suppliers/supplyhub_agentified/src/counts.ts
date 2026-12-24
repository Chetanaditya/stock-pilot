export const units = (n:number) => n.toLocaleString('en-IN')

export function plural(noun:string) {
  if (['ml','g','m'].includes(noun)) return noun
  return noun==='box' ? 'boxes' : noun+'s'
}

export function count(n:number,noun:string) {
  return units(n)+' '+(n===1 ? noun : plural(noun))
}

export function packSizeLabel(value:string) {
  const match = /^(\d+) ([a-z]+)$/.exec(value)
  return match ? count(Number(match[1]),match[2]!) : value
}

export function deliveryTime(days:readonly number[]) {
  return days.length && days.every(n=>n===days[0])
    ? count(days[0]!,'business day') : days.join('–')+' business days'
}
