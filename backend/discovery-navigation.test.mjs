import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {buildInspectionDesk,deskStrategy,pacificDate} from './inspection-desk.mjs';
import {resolveHomeArea} from './home-area.mjs';
import {JURISDICTIONS} from './jurisdictions.mjs';

// Exercise the actual server loader/route with isolated reads. Never open a DB.
function compile(path,dependencies,names){
 const source=stripTypeScriptTypes(readFileSync(new URL(path,import.meta.url),'utf8').replace(/^\uFEFF/,'').replace(/^import .*$/gm,'')).replace(/^export /gm,'');
 return new Function(...Object.keys(dependencies),`${source};return {${names.join(',')}};`)(...Object.values(dependencies));
}
const states=[{code:'WA',name:'Washington',slug:'washington',cities:[{slug:'seattle',name:'Seattle',jurisdictionId:'wa-king',jurisdictionName:'King County',covered:true}]}];
function loader({enabled=true,sourceError=false,historyError=false}={}){
 const reads=[],state={cookieReads:0,closed:0};
 const dependencies={cacheLife(){},cacheTag(){},getHomeArea:async()=>{state.cookieReads++;return {selected:true,key:'ny/new-york',jurisdictionId:'ny-nyc',covered:true};},openSiteStore:()=>({inspectionDeskHistory:async scope=>{reads.push(scope);if(historyError)throw Error('Isolated read failed');return [];},close:async()=>state.closed++}),savedStorageEnabled:()=>true,buildInspectionDesk,deskStrategy,pacificDate,JURISDICTIONS,getSourceCoverage:async()=>{if(sourceError)throw Error('Unavailable catalog');return [{id:'wa-king',enabled,inspectionCount:enabled?20:0}];},getStates:async()=>states,connection:async()=>{},resolveHomeArea};
 return {...compile('../src/lib/inspection-desk.ts',dependencies,['loadInspectionDesk','loadKingCountyDiscovery']),reads,state};
}
test('explicit county report ignores saved NYC preference without changing it',async()=>{
 const l=loader();const result=await l.loadInspectionDesk(0,'washington/greater-seattle');
 assert.equal(result.area.key,'washington/greater-seattle');assert.equal(result.report.supported,true);assert.equal(l.state.cookieReads,0);
 assert.deepEqual(l.reads,[{jurisdictionId:'wa-king',stateCode:'WA',city:''}]);assert.equal(l.state.closed,1);
});
test('explicit city pagination stays scoped and unknown area never broadens to county',async()=>{
 const l=loader();const city=await l.loadInspectionDesk(20,'washington/seattle');assert.equal(city.area.city,'Seattle');assert.equal(l.reads[0].city,'Seattle');
 const invalid=await l.loadInspectionDesk(0,'not-a-real/area');assert.equal(invalid.area.selected,false);assert.equal(invalid.report.supported,false);assert.equal(l.reads.length,1);assert.equal(l.state.cookieReads,0);
});
test('public discovery does not read reports for a disabled source',async()=>{
 const l=loader({enabled:false});assert.deepEqual(await l.loadKingCountyDiscovery(),{report:null,unavailable:false});assert.equal(l.reads.length,0);
});
test('catalog and history failures are unavailable, never fabricated empty results',async()=>{
 for(const options of [{sourceError:true},{historyError:true}]){const l=loader(options);assert.deepEqual(await l.loadKingCountyDiscovery(),{report:null,unavailable:true});assert.equal(l.state.closed,options.historyError?1:0);}
});
test('pagination route validates input and passes explicit area through with private no-store',async()=>{
 const calls=[];const {GET}=compile('../src/app/api/inspection-desk/route.ts',{loadInspectionDesk:async(offset,area)=>{calls.push({offset,area});return {area:{selected:true,key:area},report:{categories:[{id:'closures',items:[]}]},unavailable:false};}},['GET']);
 const response=await GET(new Request('https://example.test/api/inspection-desk?category=closures&offset=20&area=washington%2Fgreater-seattle'));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal((await response.json()).areaKey,'washington/greater-seattle');assert.deepEqual(calls,[{offset:20,area:'washington/greater-seattle'}]);
 for(const query of ['category=closures&offset=-1','category=unknown&offset=0',`category=closures&area=${'x'.repeat(513)}`])assert.equal((await GET(new Request('https://example.test/api/inspection-desk?'+query))).status,400);
 assert.equal(calls.length,1);
});

test('NYC explicit area selects its native strategy and scoped history',async()=>{
 const nyStates=[{code:'NY',name:'New York',slug:'new-york',cities:[{slug:'new-york-city',name:'New York City',jurisdictionId:'ny-nyc',jurisdictionName:'New York City',covered:true}]}];
 const reads=[];
 const dependencies={cacheLife(){},cacheTag(){},getHomeArea:async()=>({}),openSiteStore:()=>({inspectionDeskHistory:async scope=>{reads.push(scope);return [];},close:async()=>{}}),savedStorageEnabled:()=>true,buildInspectionDesk,deskStrategy,pacificDate,JURISDICTIONS,getSourceCoverage:async()=>[],getStates:async()=>nyStates,connection:async()=>{},resolveHomeArea};
 const {loadInspectionDesk}=compile('../src/lib/inspection-desk.ts',dependencies,['loadInspectionDesk']);
 const result=await loadInspectionDesk(0,'new-york/new-york-city');
 assert.equal(result.report.supported,true);assert.deepEqual(result.report.categories.map(c=>c.id),['monthly','closures']);assert.equal(reads[0].jurisdictionId,'ny-nyc');
});
