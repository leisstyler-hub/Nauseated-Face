import Link from 'next/link';
import type {CSSProperties} from 'react';
import {DESK_CATEGORIES} from '../../backend/desk-categories.mjs';

const sprites:Record<string,number>={monthly:0,red:1,repeats:2,closures:3,violations:4,comebacks:5,clean:6};
export function PatchCollection() {
 return <section className="discovery-block" aria-labelledby="patch-collection">
  <div className="discovery-heading"><div><p className="eyebrow text-nausea">Earned, not given</p><h2 id="patch-collection">The patch collection</h2></div><Link href="/badges" className="secondary-button">Explore the patches →</Link></div>
  <div className="discovery-patches">{DESK_CATEGORIES.map(category=><Link key={category.id} href={`/rankings/${category.slug}`} className="discovery-patch"><span className="history-patch-art" aria-hidden="true" style={{'--patch-x':`${(sprites[category.id]%4)*100/3}%`,'--patch-y':sprites[category.id]<4?'0%':'100%'} as CSSProperties}/><span>{category.name}</span></Link>)}</div>
  <p className="discovery-note">Nauseated Face patches, backed by dated official records. Open a restaurant&apos;s earned patches to see its issued awards and evidence.</p>
 </section>;
}
