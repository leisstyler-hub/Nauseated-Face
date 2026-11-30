import Link from 'next/link';
import type {ReactNode} from 'react';
import {formatInspectionDate,titleCase} from '@/lib/format';
import type {Establishment} from '@/lib/locations';
import type {PatchHistory,RestaurantProfileData} from '@/lib/profile';
import {recordedFindingCount} from '@/lib/profile';
import {citySlug} from '../../backend/jurisdictions.mjs';
import {inspectionPath} from '../../backend/inspection-detail.mjs';
import {InspectionHistoryChart} from './InspectionHistoryChart';
import {OfficialResultBadge} from './OfficialResultBadge';
import {SourceNotice} from './SourceNotice';
import {EstablishmentCard} from './EstablishmentCard';
import {ProfilePatches} from './ProfilePatches';

export function RestaurantProfile({profile,state,related,history,children}:{profile:RestaurantProfileData;state:{slug:string;name:string;code:string};related:Establishment[];history:PatchHistory;children?:ReactNode}) {
  const latest=profile.inspections[0];
  const cityPath=profile.city?`/${state.slug}/${citySlug(profile.city)}`:`/${state.slug}`;
  const authority=profile.jurisdiction?.healthAuthority??'Responsible health authority';
  const inspections=profile.inspections.map(inspection=>({...inspection,reportHref:profile.jurisdictionId==='wa-king'&&inspection.inspectionDate?inspectionPath({businessId:inspection.businessId,serialNum:inspection.serial,inspectionDate:inspection.inspectionDate}):inspection.sourceUrl}));
  const findings=latest&&profile.jurisdictionId==='wa-king'?recordedFindingCount(latest):null;
  return <article className="restaurant-profile">
    <nav aria-label="Breadcrumb" className="profile-breadcrumb"><Link href={`/${state.slug}`}>{state.name}</Link><span aria-hidden="true">/</span>{profile.city&&<><Link href={cityPath}>{titleCase(profile.city)}</Link><span aria-hidden="true">/</span></>}<span>Profile</span></nav>
    <header className="profile-hero"><p className="eyebrow">Everybody has a past. Here&apos;s the official one.</p><h1>{titleCase(profile.name)}</h1><p className="profile-address">{[profile.address&&titleCase(profile.address),profile.city&&titleCase(profile.city),state.code,profile.zip].filter(Boolean).join(', ')}</p></header>
    <section className="profile-latest" aria-label="Latest saved inspection">
      <div><p className="eyebrow">Latest saved inspection</p><p className="profile-latest-date">{latest?.inspectionDate?formatInspectionDate(latest.inspectionDate):'None dated yet'}</p></div>
      {latest&&<><div><p className="profile-latest-type">{latest.fields.inspection_type||'Inspection type not recorded'}</p><OfficialResultBadge result={latest.fields.inspection_result}/></div><div>{findings!==null&&<p className="profile-latest-findings">{findings} recorded {findings===1?'violation':'violations'}</p>}{latest.fields.inspection_score?.trim()&&<p className="profile-context">Official score: {latest.fields.inspection_score}</p>}{latest.fields.inspection_grade&&<p className="profile-context">Official grade: {latest.fields.inspection_grade}</p>}</div><a href={inspections[0].reportHref} className="profile-record-link">View historical record ↗</a></>}
    </section>
    <p className="profile-context profile-history-notice">Official historical findings, not a statement of current conditions. Kitchens change, people improve, and reinspections exist for a reason.</p>
    <ProfilePatches history={history} inspections={inspections} authority={authority}/>
    <div className="profile-content-grid">
      <div className="profile-main">
        <InspectionHistoryChart inspections={inspections} violationPoints={profile.jurisdiction?.scoring.type==='violation_points'}/>
        <section aria-labelledby="inspection-timeline"><div className="profile-section-heading"><h2 id="inspection-timeline">Inspection timeline</h2><p>{inspections.length} saved {inspections.length===1?'inspection':'inspections'}</p></div><p className="profile-context">Open a dated record for the official findings and source links.</p>
          <ol className="profile-timeline">{inspections.map(inspection=><li key={inspection.id} id={`inspection-${inspection.id}`} className="scroll-mt-24">
            <details className="profile-inspection"><summary><span className="profile-inspection-date">{inspection.inspectionDate?formatInspectionDate(inspection.inspectionDate):'Date not recorded'}</span><span className="profile-inspection-type">{inspection.fields.inspection_type||'Inspection'}</span><OfficialResultBadge result={inspection.fields.inspection_result}/><span className="profile-expand" aria-hidden="true">+</span></summary>
              <div className="profile-inspection-body">
                <div className="flex flex-wrap gap-4 text-sm">{inspection.fields.inspection_score?.trim()&&<p>Official score as published: {inspection.fields.inspection_score}</p>}{inspection.fields.inspection_grade&&<p>Official grade: {inspection.fields.inspection_grade}</p>}</div>
                {inspection.violations.length>0?<><h3 className="mt-4 font-bold">Official wording: what inspectors found</h3><ul className="profile-findings">{inspection.violations.map((v,index)=><li key={index}>{v.type&&<strong>{v.type}: </strong>}{v.description||'Finding wording not supplied'}{v.points!==null&&` (${v.points} points)`}</li>)}</ul></>:<p className="profile-context">No violation wording supplied in this saved record. This is not a current safety rating.</p>}
                <div className="patch-evidence-links"><a href={inspection.reportHref}>Full inspection record ↗</a><a data-traffic-action="official_source_click" href={inspection.sourceUrl} target="_blank" rel="noopener noreferrer">Official source ↗</a></div>
              </div>
            </details>
          </li>)}</ol>
          <p className="profile-context mt-4">Published source history may not include every inspection ever performed. Disagree with a record? <Link href="/corrections">Request a correction</Link>.</p>
        </section>
        {children}
      </div>
      <aside className="profile-sidebar">
        {related.length>0&&<section aria-label="Other businesses in this city"><p className="eyebrow">Keep exploring</p><h2>More from {titleCase(profile.city!)}</h2><div className="profile-related">{related.map(e=><EstablishmentCard key={e.id} establishment={e} stateSlug={state.slug}/>)}</div><Link href={cityPath} className="profile-record-link">Explore the city →</Link></section>}
        <section className="profile-source"><h2>Behind the records</h2><dl><div><dt>Inspection authority</dt><dd>{authority}</dd></div><div><dt>Data freshness</dt><dd>{latest?.observedAt?`Observed ${formatInspectionDate(latest.observedAt)}${latest.stale?' (refresh pending)':''}`:'Pending first refresh'}</dd></div><div><dt>Scoring system</dt><dd>{profile.jurisdiction?.scoring.type==='violation_points'?'Violation points (lower is better); red = high-risk, blue = maintenance':'As published by the responsible authority'}</dd></div></dl><SourceNotice jurisdictionId={profile.jurisdictionId}/></section>
      </aside>
    </div>
  </article>;
}
