import Link from 'next/link';
import {loadKingCountyDiscovery} from '@/lib/inspection-desk';
import {DiscoveryRows} from '@/components/DiscoveryRecords';
export const metadata={title:'Closures on record',alternates:{canonical:'/closures'}};
export default async function Closures(){
 const {report,unavailable}=await loadKingCountyDiscovery();
 const category=report?.categories.find(c=>c.id==='closures');
 return <section className="discovery-wrap public-page"><p className="eyebrow text-nausea">King County · Historical records</p><h1>Closures on record</h1><p className="public-lede">A closure belongs to a date. Later saved inspections appear alongside the record when available; they do not establish that a business is open or closed today.</p><div className="discovery-ribbon"><p><a href="https://kingcounty.gov/en/dept/dph/health-safety/food-safety/food-establishment-closures" target="_blank" rel="noopener noreferrer">Check current official closure and reopening notices ↗</a></p></div>{category?<><p className="discovery-note">Eligibility: {category.period} · {category.total} qualifying businesses · Showing {category.items.length}</p><DiscoveryRows category={category} limit={category.items.length}/></>:<p className="discovery-empty">{unavailable?'Saved closure records are temporarily unavailable.':'No published closure report is available here yet.'}</p>}<Link className="discovery-more" href="/rankings/closed-kitchen-watch?area=washington%2Fgreater-seattle">Explore the full King County closure report →</Link></section>;
}
