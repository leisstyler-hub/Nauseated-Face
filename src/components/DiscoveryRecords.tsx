import Link from 'next/link';
import type {DeskCategory,DeskItem} from './CategoryReport';
import {formatInspectionDate,titleCase} from '@/lib/format';

function label(item:DeskItem,id:string) {
 if(id==='closures')return 'Closure recorded';
 if(id==='comebacks')return `${item.change} fewer points`;
 if(id==='red')return `${item.count} critical findings`;
 if(id==='clean')return `${item.mean?.toFixed(1)} average points`;
 if(id==='violations')return `${item.count} findings`;
 return `${item.score} official points`;
}
export function DiscoveryRows({category,limit=5}:{category:DeskCategory;limit?:number}) {
 return <ol className="discovery-rows">{category.items.slice(0,limit).map((item,index)=><li key={item.id}><Link href={item.href} className="discovery-row"><span className="discovery-rank" aria-hidden="true">{index+1}</span><span className="discovery-business"><strong>{titleCase(item.name)}</strong><span>{titleCase(item.city)} · {formatInspectionDate(item.date)}</span>{item.laterVisit&&<span className="discovery-later">Later visit: {formatInspectionDate(item.laterVisit.date)}{item.laterVisit.result?` · ${item.laterVisit.result}`:''}</span>}</span><span className={`discovery-value ${category.id==='closures'?'historical':category.id==='comebacks'?'positive':''}`}>{label(item,category.id)}</span></Link></li>)}</ol>;
}
export function DiscoveryPanel({title,category,href,unavailable=false}:{title:string;category?:DeskCategory;href:string;unavailable?:boolean}) {
 return <article className="discovery-panel"><header><h3>{title}</h3><p>{category?`Eligibility: ${category.period}`:unavailable?'Saved records temporarily unavailable':'Saved official records'}</p></header>{category?.items.length?<DiscoveryRows category={category}/>:<p className="discovery-empty">{unavailable?'We could not load these records. Please try again shortly.':category?'No qualifying saved records for this period. This does not establish current conditions.':'No published report is available here yet. See sources and coverage for availability.'}</p>}<Link href={href} className="discovery-more">View the full report →</Link></article>;
}
