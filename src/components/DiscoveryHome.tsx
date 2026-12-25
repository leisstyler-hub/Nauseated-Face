import Image from 'next/image';
import Link from 'next/link';
import {Hero} from './Hero';
import {PatchCollection} from './PatchCollection';
import {DiscoveryPanel} from './DiscoveryRecords';
import {loadKingCountyDiscovery} from '@/lib/inspection-desk';
import {getSourceCoverage} from '@/lib/locations';
import {formatInspectionDate} from '@/lib/format';
import {getHomeArea} from '@/lib/home-area';
import {RegionalDiscovery} from './RegionalDiscovery';

export async function DiscoveryHome() {
 const area=await getHomeArea();
 if(area.jurisdictionId==='ny-nyc')return <div className="discovery-home"><Hero/><RegionalDiscovery jurisdictionId="ny-nyc"/></div>;
 const [{report,unavailable},sources]=await Promise.all([loadKingCountyDiscovery(),getSourceCoverage().catch(()=>[])]);
 const categories=report?.categories??[];
 const active=sources.filter(source=>source.enabled&&source.inspectionCount>0);
 return <div className="discovery-home"><Hero/><div className="discovery-wrap">
  <section className="discovery-block" id="rankings" aria-labelledby="home-rankings"><div className="discovery-heading"><div><p className="eyebrow text-nausea">King County · Dated official records</p><h2 id="home-rankings">Most Nauseating</h2></div><Link href="/most-nauseating" className="secondary-button">Full reports →</Link></div><div className="discovery-grid"><DiscoveryPanel title="Monthly Hall of Shame" category={categories.find(c=>c.id==='monthly')} href="/rankings/monthly-hall-of-shame?area=washington%2Fgreater-seattle" unavailable={unavailable}/><DiscoveryPanel title="Red Violation Report" category={categories.find(c=>c.id==='red')} href="/most-nauseating#critical-findings" unavailable={unavailable}/></div><p className="discovery-note">Each report keeps its own eligibility window. Points and critical-finding counts are different measures; historical findings do not establish current conditions.</p></section>
  <section className="discovery-block discovery-grid" aria-label="Closures and improvements"><div><div className="discovery-heading"><div><p className="eyebrow text-nausea">Closures on record</p><h2>Recently closed</h2></div><Link href="/closures" className="secondary-button">All records →</Link></div><DiscoveryPanel title="King County" category={categories.find(c=>c.id==='closures')} href="/closures" unavailable={unavailable}/></div><div><div className="discovery-heading"><div><p className="eyebrow text-nausea">Progress across inspections</p><h2>Comebacks</h2></div></div><DiscoveryPanel title="Fewer points on the next routine visit" category={categories.find(c=>c.id==='comebacks')} href="/most-nauseating#comebacks" unavailable={unavailable}/><p className="discovery-note">A point reduction is an improvement in the saved record. It does not establish a reopening or current conditions.</p></div></section>
  <PatchCollection/>
  {active.length>0&&<section className="discovery-block" aria-label="Saved source coverage"><div className="discovery-stats">{active.map(source=><div key={source.id}><strong>{source.inspectionCount.toLocaleString('en-US')}</strong><span>saved inspections · {source.name}</span><small>{source.lastInspectionDate?`Records through ${formatInspectionDate(source.lastInspectionDate)}`:'Date range unavailable'}</small></div>)}</div><p className="discovery-note"><Link href="/coverage">Source coverage and refresh details →</Link></p></section>}
  <div className="discovery-ribbon"><Image src="/micah/nf-face-64.webp" width={32} height={32} alt=""/><p>Own or run a place we list? <Link href="/contact">Respond or ask for a correction.</Link> We check requests against the official record.</p></div>
 </div></div>;
}
