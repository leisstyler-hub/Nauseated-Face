// Inspection evidence candidates for the persisted award ledger.
// Clean Plate launch includes verified saved history; other inspection badges
// retain their November occurrence cutoff. Issue times are assigned by the ledger.
const definitions = [
  ['clean', 'Clean Plate Award', 6],
  ['comebacks', 'Recent Comebacks', 5],
  ['red', 'Red Violation Report', 1],
  ['repeats', 'Repeat Offenders', 2],
  ['closures', 'Closed Kitchen Watch', 3],
];
const date = value => {
  const day = String(value ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day ? day : null;
};
const score = value => value !== undefined && value !== null && String(value).trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
const complete = e => Number.isInteger(e.rowCount) && e.rowCount > 0 && Array.isArray(e.violations);
const codes = e => new Set(e.violations.map(v => String(v.description ?? '').match(/^\s*(\d+)\s*-/)?.[1]).filter(Boolean));

export function buildProfilePatches(profile, {today = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Los_Angeles'}).format(new Date()), startDate = '2026-11-01'} = {}) {
  if (profile.jurisdictionId !== 'wa-king') return {supported:false, patches:[]};
  const lists = Object.fromEntries(definitions.map(([id]) => [id, []]));
  const seen = new Set();
  const allEvents = (profile.inspections ?? []).filter(e => {
    if (!e.id || seen.has(e.id)) return false;
    seen.add(e.id);
    return date(e.inspectionDate) && date(e.inspectionDate) <= today;
  }).map(e => ({...e, date:date(e.inspectionDate), score:score(e.fields.inspection_score)})).sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const events=allEvents.filter(e=>e.fields?.inspection_type==='Routine Inspection/Field Review');
  const dates = new Map();
  for (const e of events) dates.set(e.date, [...(dates.get(e.date) ?? []), e]);
  const days = [...dates.values()];
  const occurrence = (events, extra = {}) => ({id:events.map(e=>e.id).join(':'),date:events.at(-1).date,inspectionIds:events.map(e=>e.id),...extra});
  let closure=[];
  const saveClosure=()=>{if(closure.length)lists.closures.push(occurrence(closure,{id:closure[0].id,date:closure[0].date}));};
  for(const e of allEvents.filter(e=>complete(e)&&String(e.fields?.inspection_closed_business).trim().toLowerCase()==='yes')){
    if(closure.length&&Date.parse(e.date)-Date.parse(closure[0].date)>=14*86400000){saveClosure();closure=[];}
    closure.push(e);
  }
  saveClosure();
  for (const group of days) {
    // Ambiguous same-day routine visits cannot create a clean/trend award.
    if (group.length === 1) {
      const e = group[0];
      if (complete(e) && e.score === 0 && e.violations.length === 0 && e.fields.inspection_result === 'Satisfactory') lists.clean.push(occurrence([e]));
    }
    for (const e of group) if (complete(e) && e.violations.some(v => String(v.type).trim().toUpperCase() === 'RED')) lists.red.push(occurrence([e]));
  }
  let previous = null;
  const runs = new Map();
  for (const group of days) {
    if (group.length !== 1 || !complete(group[0])) {
      previous = null;
      // Unknown history interrupts evidence of consecutiveness, but does not
      // prove an existing episode ended. Keep it blocked until explicit absence.
      for (const run of runs.values()) run.blocked = true;
      continue;
    }
    const current = group[0];
    if (previous && previous.score !== null && current.score !== null && current.score < previous.score) lists.comebacks.push(occurrence([previous,current]));
    previous = current;
    const present = codes(current);
    for (const [code,run] of runs) if (!present.has(code)) {
      if (run.events.length >= 2) lists.repeats.push(occurrence(run.events,{code,id:`${run.events[0].id}:${code}`,date:run.events[1].date}));
      runs.delete(code);
    }
    for (const code of present) {
      const run = runs.get(code);
      if (!run) runs.set(code,{events:[current],blocked:false});
      else if (!run.blocked) run.events.push(current);
    }
  }
  for (const [code,run] of runs) if (run.events.length >= 2) lists.repeats.push(occurrence(run.events,{code,id:`${run.events[0].id}:${code}`,date:run.events[1].date}));
  return {supported:true,patches:definitions.map(([id,name,sprite]) => ({id,name,sprite,occurrences:lists[id].filter(o=>id==='clean'?today>=startDate:o.date>=startDate).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))})).filter(p=>p.occurrences.length)};
}
