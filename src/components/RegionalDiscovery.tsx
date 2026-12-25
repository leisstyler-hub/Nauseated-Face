import Link from 'next/link';
import {getSourceCoverage,getStates,getCityEstablishments} from '@/lib/locations';
import {loadKingCountyDiscovery,loadNycDiscovery} from '@/lib/inspection-desk';
import {DiscoveryPanel} from './DiscoveryRecords';
import {EstablishmentCard} from './EstablishmentCard';
import {SearchBox} from './SearchBox';
import {formatInspectionDate} from '@/lib/format';

export async function RegionalDiscovery({jurisdictionId}:{jurisdictionId:'wa-king'|'ny-nyc'}) {
 const [sourceResult,stateResult]=await Promise.allSettled([getSourceCoverage(),getStates()]);
 const sources=sourceResult.status==='fulfilled'?sourceResult.value:[];
 const states=stateResult.status==='fulfilled'?stateResult.value:[];
 const source=sources.find(s=>s.id===jurisdictionId);
 const state=states.find(s=>s.code===(jurisdictionId==='wa-king'?'WA':'NY'));
 const cities=state?.cities.filter(c=>c.jurisdictionId===jurisdictionId)??[];
 const title=jurisdictionId==='wa-king'?'King County':'New York City';
 const published=Boolean(source?.enabled&&source.inspectionCount>0);
 const {report,unavailable}=published?await (jurisdictionId==='wa-king'?loadKingCountyDiscovery():loadNycDiscovery()):{report:null,unavailable:false};
 const reads=published?await Promise.allSettled(cities.filter(c=>c.covered).slice(0,4).map(c=>getCityEstablishments(state!.code,c.name,5))):[];
 const records=reads.flatMap(result=>result.status==='fulfilled'?result.value:[]).sort((a,b)=>(b.latestInspectionDate??'').localeCompare(a.latestInspectionDate??'')).slice(0,12);
 return <section className="discovery-wrap public-page"><nav className="discovery-note" aria-label="Breadcrumb"><Link href="/">Home</Link> / {title}</nav><p className="eyebrow text-nausea">Official public records</p><h1>{title}</h1><p className="public-lede">{source?.healthAuthority??'Official health-department inspection records'}. Dated findings, saved history, and the source behind every record.</p>
  <SearchBox state={state?.code??''} jurisdiction={jurisdictionId} placeholder={`Search ${title} restaurants`}/>
  {!published?<div className="discovery-panel coverage-pending"><h2>{sourceResult.status==='rejected'?'Coverage temporarily unavailable':'Coverage is being prepared'}</h2><p>{sourceResult.status==='rejected'?'We could not load source availability. Please try again shortly.':'This source is not serving saved inspection records in this application yet. Rankings and awards will appear only after its source and rules are verified.'}</p><Link href="/coverage" className="discovery-more">See current coverage →</Link></div>:<>
   <p className="discovery-note">{source!.inspectionCount.toLocaleString('en-US')} saved inspections{source?.lastInspectionDate?` · Records through ${formatInspectionDate(source.lastInspectionDate)}`:''}. <Link href="/coverage">Coverage and freshness →</Link></p>
   <div className="discovery-grid discovery-block"><DiscoveryPanel title="Monthly Hall of Shame" category={report?.categories.find(c=>c.id==='monthly')} href={jurisdictionId==='wa-king'?'/most-nauseating':'/rankings/monthly-hall-of-shame?area=new-york%2Fnew-york-city'} unavailable={unavailable}/><DiscoveryPanel title="Closures on record" category={report?.categories.find(c=>c.id==='closures')} href={jurisdictionId==='wa-king'?'/closures':'/rankings/closed-kitchen-watch?area=new-york%2Fnew-york-city'} unavailable={unavailable}/></div>
   {jurisdictionId==='ny-nyc'&&<p className="discovery-note">NYC records cover active establishments and a limited history. Saved coverage may be incomplete; closure records do not establish current status. <a href="https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j">Official source and dataset details</a>.</p>}
   <section className="discovery-block"><div className="discovery-heading"><div><p className="eyebrow text-nausea">Explore the history</p><h2>Recent saved records</h2></div></div><p className="discovery-note">A selection from the first four covered cities below, ordered by latest saved inspection date.</p>{reads.some(r=>r.status==='rejected')&&<p role="status" className="discovery-note">Some city records are temporarily unavailable.</p>}<div className="discovery-grid">{records.map(e=><EstablishmentCard key={e.id} establishment={e} stateSlug={state!.slug}/>)}</div></section>
  </>}
  <section className="discovery-block"><div className="discovery-heading"><h2>Explore the area</h2></div><nav className="discovery-chips" aria-label={`${title} locations`}>{cities.map(city=><Link key={city.slug} href={`/${state!.slug}/${city.slug}`}>{city.name}{!city.covered&&<small> · {city.status==='unavailable'?'Unavailable':'Coming soon'}</small>}</Link>)}</nav></section>
 </section>;
}
