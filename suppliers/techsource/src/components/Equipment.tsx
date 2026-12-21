import { useId } from 'react'
import type { Product } from '../domain/types.ts'

/** Schematic catalogue illustrations. The same drawing identifies related configurations. */
export function Equipment({ product }: { product: Product }) {
  const id = useId()
  const kind = 'kind' in product.specs ? product.specs.kind : ''
  const chassis = 'url(#' + id + ')'
  const screen = 'url(#' + id + '-screen)'
  const vents = (count: number, x: number, y: number, spacing: number) =>
    Array.from({length: count}, (_, i) => <path key={i} d={`M${x + spacing*i} ${y}v14`} stroke="#889bb1" strokeWidth="2"/>)
  let device
  switch (product.category) {
    case 'monitors':
    case 'laptops': {
      const notebook = product.category === 'laptops'
      device = <g transform="translate(20 6) skewY(-4)">
        <rect x="28" y="21" width="161" height="98" rx="5" fill={chassis}/>
        <rect x="33" y="26" width="151" height="86" rx="2" fill={screen}/>
        <path d="M33 98 Q76 51 111 65 T184 39 V57 Q150 93 113 78 T33 110Z" fill="#6594fc" opacity=".7"/>
        <path d="M33 103 Q78 65 116 83 T184 55 V71 Q153 105 116 91 T46 111Z" fill="#8faef5" opacity=".5"/>
        {notebook ? <><path d="M28 119h161l26 21-159 4-30-21z" fill="#8596a9"/><path d="M37 121h147l16 12-145 2z" fill="#35465c"/>{[0,1,2].map(i=><path key={i} d={`M${45+i*4} ${123+i*3}l140 -1`} stroke="#718098"/>)}<path d="m26 123 30 21 159-4v3l-159 5-30-21z" fill="#37465a"/></> :
          <><path d="M99 119h19l2 15-21 1z" fill="#4c6077"/><path d="m92 134 34-1 16 6-61 2z" fill="#6d8098"/></>}
      </g>
      break
    }
    case 'desktops':
    case 'ups-power':
      device = <g><path d="m82 38 59-13 35 16-57 14z" fill="#617389"/><path d="m119 55 57-14v78l-57 17z" fill="#304054"/><path d="m82 38 37 17v81l-37-18z" fill={chassis}/><circle cx="99" cy="64" r="4" fill="#8ac3ff"/>{[0,1,2,3,4].map(i=><path key={i} d={`m88 ${88+i*5} 23 10`} stroke="#7991a7"/>)}{vents(10,130,64,4)}</g>
      break
    case 'printers-scanners':
      device = <g><path d="m54 73 113-15 30 19v39l-107 16-36-20z" fill={chassis}/><path d="m54 73 109-17 34 21-107 16z" fill="#8596aa"/><path d="m72 61 85-13 10 10-86 15z" fill="#42566b"/><path d="m83 63-4-26 70-9 5 25z" fill="#f9fcff" stroke="#8494a6"/><path d="m104 106 74-10v10l-74 11z" fill="#121c2b"/><path d="m107 111 61-8 9 9-61 10z" fill="#e3eaf1"/></g>
      break
    case 'peripherals':
      if (kind === 'Mouse') device = <g transform="rotate(-22 124 80)"><rect x="98" y="35" width="58" height="92" rx="28" fill={chassis}/><path d="M127 37v32" stroke="#889db4"/><rect x="124" y="49" width="7" height="18" rx="3" fill="#8194ac"/></g>
      else if (kind === 'Headset') device = <g fill={chassis}><path d="M86 91V72a39 39 0 0 1 78 0v20" stroke="#34495e" strokeWidth="10" fill="none"/><rect x="76" y="79" width="24" height="40" rx="10"/><rect x="152" y="79" width="24" height="40" rx="10"/><path d="m160 111-15 13h-19" fill="none" stroke="#65778c" strokeWidth="5"/></g>
      else if (kind === 'Webcam') device = <g><rect x="78" y="51" width="98" height="44" rx="18" fill={chassis}/><circle cx="128" cy="73" r="15" fill="#1b344e" stroke="#8399ae" strokeWidth="4"/><circle cx="129" cy="69" r="4" fill="#96c8fb"/><path d="m113 95-7 16h45l-10-16" fill="#586c81"/></g>
      else device = <g transform="translate(8 17) skewY(-8)"><rect x="32" y="67" width="177" height="55" rx="5" fill={chassis}/>{Array.from({length:48},(_,i)=><rect key={i} x={41+i%12*13} y={73+Math.floor(i/12)*10} width="10" height="7" rx="1" fill="#8090a4"/>)}</g>
      break
    case 'storage-memory':
      device = <g transform="rotate(-10 125 80)"><rect x="49" y="58" width="150" height="45" rx="4" fill="#2e665e"/><path d="M58 101h134" stroke="#c99e51" strokeWidth="7"/>{[0,1,2,3].map(i=><rect key={i} x={61+33*i} y="66" width="25" height="24" fill={chassis}/>)}</g>
      break
    default:
      device = <g><path d="m41 75 129-20 37 21-132 24z" fill="#7b8ea4"/><path d="m75 100 132-24v20L75 120z" fill={chassis}/><path d="m41 75 34 25v20l-34-23z" fill="#3c4f65"/>{Array.from({length:product.category === 'networking'?8:4},(_,i)=><rect key={i} x={83+i*14} y={100-i*2.5} width="10" height="8" fill="#0a1727" stroke="#aebaca"/>)}</g>
  }
  return <svg aria-hidden="true" viewBox="0 0 250 160" className="ts-equipment"><defs>
    <linearGradient id={id} x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#53677d"/><stop offset="1" stopColor="#172635"/></linearGradient>
    <linearGradient id={id+'-screen'} x2="1" y2="1"><stop stopColor="#122555"/><stop offset=".65" stopColor="#275ccc"/><stop offset="1" stopColor="#adcaff"/></linearGradient>
    </defs><ellipse cx="129" cy="140" rx="77" ry="5" fill="#7491ae" opacity=".16"/>{device}</svg>
}
