import { getHomeArea } from "@/lib/home-area";
import { Face } from "@/components/Face";
import Link from "next/link";
import { LocationSelector, type SelectorState } from "@/components/LocationSelector";
import { STATUS_LABEL, getStates, getSourceCoverage } from "@/lib/locations";
import {guestsEnabled} from '@/lib/guests';

const NAV_LINKS = [
  { href: "/king-county", label: "King County" },
  { href: "/nyc", label: "NYC" },
  { href: "/most-nauseating", label: "Most Nauseating" },
  { href: "/closures", label: "Closures" },
  { href: "/badges", label: "Badges" },
  { href: "/search", label: "Search" },
];

export async function SiteHeader() {
  const area = await getHomeArea();
  const links=area.jurisdictionId==='ny-nyc'?NAV_LINKS.map(link=>link.href==='/most-nauseating'?{...link,href:'/rankings/monthly-hall-of-shame?area=new-york%2Fnew-york-city'}:link.href==='/closures'?{...link,href:'/rankings/closed-kitchen-watch?area=new-york%2Fnew-york-city'}:link):NAV_LINKS;
  const source = (await getSourceCoverage().catch(()=>[])).find(s=>s.id==="wa-king");
  const states: SelectorState[] = (await getStates()).map((state) => ({
    code: state.code,
    name: state.name,
    slug: state.slug,
    cities: state.cities.map((city) => ({
      name: city.name,
      slug: city.slug,
      statusLabel: STATUS_LABEL[city.status],
      covered: city.covered,
      inspectionCount: city.inspectionCount,
      latitude: city.latitude,
      longitude: city.longitude,
    })),
  }));
  return (
    <header className="site-header sticky top-0 z-40 border-b border-card-border bg-background/90 backdrop-blur">
      <div className="site-header-inner">
        <Link href="/" aria-label="Nauseated Face home" className="flex items-center gap-2">
          <span className="text-2xl sm:text-3xl" aria-hidden>
            <Face />
          </span>
          <span className="site-wordmark">
            Nauseated Face
          </span>
        </Link>
        <nav className="site-desktop-nav" aria-label="Main navigation">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="transition-colors hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {guestsEnabled()&&<Link href="/account" className="inline-flex min-h-11 items-center rounded-full border border-card-border bg-card px-3 text-xs font-bold sm:text-sm">Account</Link>}
          <details className="site-mobile-menu"><summary>Menu</summary><nav aria-label="Mobile navigation">{links.map(link=><Link key={link.href} href={link.href}>{link.label}</Link>)}<Link href="/locations">All locations</Link><Link href="/methodology">How it works</Link></nav></details>
          <LocationSelector states={states} initialArea={area.key} regionInspectionCount={source?.enabled ? source.inspectionCount : 0} />
        </div>
      </div>
    </header>
  );
}
