import Link from 'next/link';
import {loadKingCountyDiscovery} from '@/lib/inspection-desk';
import {DiscoveryPanel} from '@/components/DiscoveryRecords';
import {DESK_CATEGORIES} from '../../../backend/desk-categories.mjs';
export const metadata={title:'Most Nauseating inspection reports',alternates:{canonical:'/most-nauseating'}};
export default async function MostNauseating(){
 const {report,unavailable}=await loadKingCountyDiscovery();
 return <section className="discovery-wrap public-page"><p className="eyebrow text-nausea">King County · Official records in context</p><h1>Most Nauseating</h1><p className="public-lede">Different ways to explore the inspection record. Dates and eligibility windows stay with each report; these are historical findings, not current safety ratings.</p><div className="discovery-grid">{DESK_CATEGORIES.filter(c=>['monthly','red','comebacks','violations'].includes(c.id)).map(c=><div id={c.id==='red'?'critical-findings':c.id} key={c.id}><DiscoveryPanel title={c.name} category={report?.categories.find(category=>category.id===c.id)} href={`/rankings/${c.slug}?area=washington%2Fgreater-seattle`} unavailable={unavailable}/></div>)}</div><p className="discovery-note">These report links stay scoped to King County without changing your saved city. <Link href="/king-county">Explore King County</Link> or <Link href="/locations">choose another location</Link>.</p></section>;
}
