import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildProfilePatches} from './profile-patches.mjs';

const visit=(id,date,score='0',violations=[],extra={})=>({id,businessId:'business',serial:id,inspectionDate:date,rowCount:Math.max(1,violations.length),fields:{inspection_type:'Routine Inspection/Field Review',inspection_score:score,inspection_result:'Satisfactory',...extra},violations});
const finding=(code='01',type='RED')=>({description:`${code} - Official finding`,type,points:'5'});
const build=(inspections,jurisdictionId='wa-king')=>buildProfilePatches({jurisdictionId,inspections},{today:'2026-11-30',startDate:'2026-01-01'});
const occurrences=(result,id)=>result.patches.find(p=>p.id===id)?.occurrences??[];

test('clean counts only complete saved routine inspections with explicit perfect points and no findings',()=>{
 const result=build([visit('yes','2026-01-01'),visit('findings','2026-02-01','0',[finding()]),visit('missing','2026-03-01',''),visit('followup','2026-04-01','0',[],{inspection_type:'Return Inspection'}),{...visit('empty','2026-05-01'),rowCount:0},visit('fail','2026-06-01','0',[],{inspection_result:'Unsatisfactory'})]);
 assert.deepEqual(occurrences(result,'clean').map(o=>o.inspectionIds),[['yes']]);
});
test('red counts inspections, not duplicate rows or repeated reads; dates and IDs remain exact',()=>{
 const a=visit('a','2026-01-01','10',[finding(),finding()]);
 const result=build([a,a,visit('b','2026-02-01','5',[finding('02')])]);
 assert.equal(occurrences(result,'red').length,2);
 assert.deepEqual(occurrences(result,'red')[1].inspectionIds,['a']);
 assert.equal(occurrences(result,'red')[1].date,'2026-01-01');
 assert.ok(!Object.hasOwn(occurrences(result,'red')[0],'awardedAt'));
});
test('recurrence continues one episode, ends on an explicit complete absence and can recur again',()=>{
 const events=[visit('a','2026-01-01','5',[finding()]),visit('b','2026-02-01','5',[finding()]),visit('c','2026-03-01','5',[finding()]),visit('d','2026-04-01'),visit('e','2026-05-01','5',[finding()]),visit('f','2026-06-01','5',[finding()])];
 const result=build(events);
 assert.deepEqual(occurrences(result,'repeats').map(o=>o.inspectionIds),[['e','f'],['a','b','c']]);
 assert.equal(occurrences(result,'repeats')[1].code,'01');
});
test('same-day visits cannot manufacture a trend or perfect award from conflicting records',()=>{
 const result=build([visit('a','2026-01-01','5',[finding()]),visit('b','2026-01-01','0')]);
 assert.equal(occurrences(result,'repeats').length,0);
 assert.equal(occurrences(result,'comebacks').length,0);
 assert.equal(occurrences(result,'clean').length,0);
});
test('comebacks compare adjacent routine dates and do not skip a missing score',()=>{
 const result=build([visit('a','2026-01-01','20',[finding()]),visit('b','2026-02-01',''),visit('c','2026-03-01','0'),visit('d','2026-04-01','10',[finding()]),visit('e','2026-05-01','0')]);
 assert.deepEqual(occurrences(result,'comebacks').map(o=>o.inspectionIds),[['d','e']]);
});
test('unknown completeness cannot end or inflate a recurring episode',()=>{
 const result=build([visit('a','2026-01-01','5',[finding()]),visit('b','2026-02-01','5',[finding()]),{...visit('unknown','2026-03-01'),rowCount:0},visit('c','2026-04-01','5',[finding()]),visit('d','2026-05-01','5',[finding()])]);
 assert.equal(occurrences(result,'repeats').length,1);
});
test('unsupported jurisdictions, future and invalid dates never acquire patches or guessed monthly/closure counts',()=>{
 assert.equal(build([visit('a','2026-01-01')],'md-montgomery').supported,false);
 const result=build([visit('future','2027-01-01'),visit('bad','2026-02-31'),visit('closure','2026-01-01','5',[finding()],{inspection_closed_business:'Yes'})]);
 assert.equal(occurrences(result,'clean').length,0);
 for(const id of ['monthly','violations'])assert.equal(occurrences(result,id).length,0);
});

test('live awards begin in November; older records can support a November comparison but not older awards',()=>{
 const result=buildProfilePatches({jurisdictionId:'wa-king',inspections:[visit('old','2026-10-01','10',[finding()]),visit('new','2026-11-02','0')]},{today:'2026-11-30'});
 assert.deepEqual(occurrences(result,'clean').map(o=>o.inspectionIds),[['new']]);
 assert.equal(occurrences(result,'red').length,0);
 assert.deepEqual(occurrences(result,'comebacks')[0].inspectionIds,['old','new']);
});

test('closure action starts a fourteen-day grace window; records inside it are evidence rather than more awards',()=>{
 const close=(id,date)=>visit(id,date,'5',[],{inspection_closed_business:'Yes'});
 const result=build([close('a','2026-11-01'),close('b','2026-11-14'),close('c','2026-11-15')]);
 assert.deepEqual(occurrences(result,'closures').map(o=>o.inspectionIds),[['c'],['a','b']]);
 assert.equal(occurrences(result,'closures')[1].date,'2026-11-01');
 assert.equal(occurrences(result,'closures')[1].id,'a');
});

test('November Clean Plate launch recognizes verified older perfect inspections without backdating other badges',()=>{
 const result=buildProfilePatches({jurisdictionId:'wa-king',inspections:[visit('clean-2025','2025-11-05'),visit('clean-july','2026-07-20'),visit('red-june','2026-06-01','5',[finding()]),visit('missing','2026-03-01','')]},{today:'2026-11-30'});
 assert.deepEqual(occurrences(result,'clean').map(o=>o.inspectionIds),[['clean-july'],['clean-2025']]);
 assert.equal(occurrences(result,'red').length,0);
 assert.equal(occurrences(result,'comebacks').length,0);
 assert.equal(occurrences(buildProfilePatches({jurisdictionId:'wa-king',inspections:[visit('old','2025-11-05')]},{today:'2026-10-31'}),'clean').length,0);
});
