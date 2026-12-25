import Image from 'next/image';
import {getHomeArea} from '@/lib/home-area';
import {getStates} from '@/lib/locations';
import Link from 'next/link';
import {SearchBox} from './SearchBox';
import {ChooseCityButton} from './ChooseCityButton';

export async function Hero() {
 const [area,states]=await Promise.all([getHomeArea(),getStates()]);
 const washington=states.find(state=>state.code==='WA');
 const cities=washington?.cities.filter(city=>city.jurisdictionId==='wa-king' && city.slug!=='seattle').sort((a,b)=>b.inspectionCount-a.inspectionCount||a.name.localeCompare(b.name))??[];
 return <section className="hero discovery-hero"><div className="hero-copy"><p className="eyebrow text-nausea">Official inspection records · In plain English</p><h1>The food-safety watchdog <span className="text-nausea">no one asked for.</span></h1><p className="hero-description">Real inspections. Real findings. Explore what health departments recorded, follow the inspection history, and get the full picture before you eat.</p><div className="discovery-search"><SearchBox clearOnNavigate state={area.stateCode} city={area.city} jurisdiction={area.jurisdictionId} placeholder="Search a restaurant, city, or address"/></div>
  <p className="discovery-picker-label">Explore by location</p><ChooseCityButton/><nav className="discovery-chips" aria-label="Browse inspection locations"><Link className="featured" href="/washington/seattle">Seattle</Link>{cities.slice(0,8).map(city=><Link key={city.slug} href={`/${washington!.slug}/${city.slug}`}>{city.name}</Link>)}<Link href="/nyc">New York City</Link><Link href="/locations">All locations →</Link></nav>
  {area.selected&&<p className="discovery-note">Search area: {area.label}. <Link href="/search?state=&city=&jurisdiction=">Search all covered locations →</Link></p>}
 </div><div className="discovery-mascot"><Image src="/micah/mascot-512.webp" width={512} height={512} sizes="(max-width: 767px) 160px, (max-width: 1023px) 30vw, 420px" alt="The Nauseated Face mascot, looking queasy" priority/></div></section>;
}
