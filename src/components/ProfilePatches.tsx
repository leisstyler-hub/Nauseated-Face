'use client';

import {useEffect,useId,useRef,useState,type CSSProperties} from 'react';
import {formatInspectionDate} from '@/lib/format';
import type {HistoryPatch,PatchHistory,ProfileInspection} from '@/lib/profile';

export type PatchInspection = ProfileInspection & {reportHref:string};

function PatchArtwork({patch}:{patch:HistoryPatch}) {
  return <span className="history-patch-art" aria-hidden="true" style={{'--patch-x':`${(patch.sprite%4)*100/3}%`,'--patch-y':patch.sprite<4?'0%':'100%'} as CSSProperties}>
    <span className="history-patch-counter">×{patch.occurrences.length}</span>
  </span>;
}

export function ProfilePatches({history,inspections,authority}:{history:PatchHistory;inspections:PatchInspection[];authority:string}) {
  const [selected,setSelected]=useState<HistoryPatch|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const heading=useId();
  const trigger=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{
    if(!selected||!dialog.current)return;
    const element=dialog.current;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    element.showModal();
    return ()=>{element.close();document.body.style.overflow=previousOverflow;trigger.current?.focus();};
  },[selected]);
  const byId=new Map(inspections.map(i=>[i.id,i]));
  return <section className="profile-patches" aria-label="Restaurant patch history">
    <div className="profile-section-heading"><h2>Their patch history</h2>{history.patches.length>0&&<p>Select a patch to view its records.</p>}</div>
    {history.patches.length>0?<>
      <div className="history-patch-gallery">{history.patches.map(patch=><button key={patch.id} type="button" className="history-patch-button" aria-haspopup="dialog" aria-label={`${patch.name}, ${patch.occurrences.length} awards. View records`} onClick={event=>{trigger.current=event.currentTarget;setSelected(patch);}}>
        <PatchArtwork patch={patch}/><span className="history-patch-name">{patch.name}</span><span className="history-patch-caption">{patch.occurrences.length} {patch.occurrences.length===1?'award':'awards'} · Since November 2026</span>
      </button>)}</div>
      <p className="profile-context">Live badge history begins November 2026. Counts cover issued awards backed by the available official records. These are Nauseated Face patches, not awards issued by the health department.</p>
    </>:<p className="profile-context">{!history.supported?'Patch history is not yet available for this inspection source.':history.available===false?'Patch history is temporarily unavailable.':'No badge awards recorded for this business since November 2026.'} Official inspection history remains available below.</p>}
    <dialog ref={dialog} aria-labelledby={heading} className="patch-dialog" onCancel={()=>setSelected(null)} onClose={()=>setSelected(null)} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)setSelected(null);}}}>
      {selected&&<>
        <div className="patch-dialog-heading"><h2 id={heading}>{selected.name}</h2><button type="button" onClick={()=>setSelected(null)} aria-label="Close badge information" className="patch-dialog-close">×</button></div>
        <div className="patch-dialog-scroll">
          <div className="patch-dialog-intro"><PatchArtwork patch={selected}/><div><p className="patch-dialog-count">{selected.occurrences.length} {selected.occurrences.length===1?'award':'awards'}</p><p className="profile-context">Live badge history · Since November 2026</p><p className="profile-context">{authority}</p></div></div>
          <ol className="patch-occurrences">{selected.occurrences.map((occurrence,index)=><li key={`${occurrence.id}:${occurrence.code??''}`}>
            <h3>Occurrence {selected.occurrences.length-index} · {formatInspectionDate(occurrence.date)}</h3>
            {occurrence.issuedAt&&<p className="profile-context">Award issued {formatInspectionDate(occurrence.issuedAt)}</p>}
            {occurrence.period&&<p className="profile-context">Report month: {occurrence.period} · Jurisdiction placement: #{occurrence.placement}</p>}
            {occurrence.inspectionIds.map(id=>{const inspection=byId.get(id);if(!inspection)return <p key={id}>Supporting record temporarily unavailable.</p>;return <div key={id} className="patch-evidence-record">
              <p className="eyebrow">Inspection date</p><p className="patch-evidence-date">{formatInspectionDate(inspection.inspectionDate!)}</p>
              <p>{inspection.fields.inspection_type}</p>
              <p>{inspection.fields.inspection_result||'Result not recorded'}{inspection.fields.inspection_score?.trim()?` · Official score: ${inspection.fields.inspection_score}`:''}</p>
              <details><summary>Official findings</summary>{inspection.violations.length>0?<ul>{inspection.violations.map((finding,n)=><li key={n}>{finding.type&&<strong>{finding.type}: </strong>}{finding.description||'Finding wording not supplied'}{finding.points!==null&&` (${finding.points} points)`}</li>)}</ul>:<p>No violation wording supplied in this saved record.</p>}</details>
              <div className="patch-evidence-links"><a href={inspection.reportHref}>View full record ↗</a><a href={inspection.sourceUrl} target="_blank" rel="noopener noreferrer">Official source ↗</a></div>
            </div>;})}
          </li>)}</ol>
          <p className="profile-context">Inspection dates and award issue dates are separate. Historical findings do not establish current conditions.</p>
        </div>
      </>}
    </dialog>
  </section>;
}
