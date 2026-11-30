import {openSiteStore,refreshAuthorized} from '../../../../../backend/production.mjs';
import {checkBadgeAwards} from '../../../../../backend/badge-awards.mjs';

export const maxDuration=300;
async function check(request){
  if(!refreshAuthorized(request))return Response.json({error:'Unauthorized'},{status:401});
  let store;
  try{store=openSiteStore();const result=await checkBadgeAwards(store,{bootstrap:request.method==='POST'&&new URL(request.url).searchParams.get('bootstrap')==='november'});return Response.json(result,{status:result.deferred?202:200,headers:{'Cache-Control':'no-store'}});}
  catch {return Response.json({error:'Badge check failed; existing awards retained'},{status:503,headers:{'Cache-Control':'no-store'}});}
  finally {await store?.close();}
}
export const GET=check;
export const POST=check;
