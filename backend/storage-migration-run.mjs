import {pathToFileURL} from 'node:url';
import {openSiteStore,productionEnabled} from './production.mjs';
import {normalizeStorage,restoreLegacyStorage,storageManifest,prepareStorage} from './normalized-storage.mjs';
export async function verifyStorageServing(sha,fetcher=fetch,{requireCompatibility=true}={}){
 const response=await fetcher('https://www.nauseated-face.app/api/release',{cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Cannot verify serving application');
 const proof=await response.json();
 if(proof.commitSha!==sha)throw Error('Matching application is not serving production');
 if(requireCompatibility&&![4,5].every(version=>proof.storageLayouts?.includes(version)))throw Error('Serving application is not storage-compatible');
 return true;
}
export async function runStorageMigration({store,servingSha,action,verifyServing=verifyStorageServing}){
 if(!/^[a-f0-9]{40}$/.test(servingSha??'')||!['prepare','inspect','apply','recover'].includes(action))throw Error('Invalid storage migration scope');
 if(await verifyServing(servingSha,undefined,{requireCompatibility:action!=='prepare'})!==true)throw Error('Matching compatible application must be serving');
 const client=await store.pool.connect();let locked=false,damaged;
 try{
  const lock=(await client.query('SELECT pg_try_advisory_lock(78623491) AS locked')).rows[0];
  if(!lock?.locked)throw Error('Importer active; migration deferred without changes');
  locked=true;
  await client.query("SET statement_timeout='120s'");
  const pinned={connect:async()=>({query:client.query.bind(client),release(error){if(error)damaged=error;}})};
  const result=action==='inspect'?{changed:false}:await (action==='prepare'?prepareStorage:action==='apply'?normalizeStorage:restoreLegacyStorage)(pinned);
  // Full independent byte/count/fingerprint readback is OUTSIDE the exclusive
  // DDL transaction, while this session still excludes source importers.
  const readback=await storageManifest(client);
  if(result.before)for(const key of ['records','revisions','relations']){
   if(JSON.stringify(result.before[key])!==JSON.stringify(readback[key]))throw Error('Post-commit storage parity failed: '+key+'; retain compatible application and investigate');
  }
  return {...result,readback,servingSha,independentReadback:true};
 }finally{
  if(locked&&!damaged){try{await client.query('SELECT pg_advisory_unlock(78623491)');await client.query("RESET statement_timeout");}catch(error){damaged=error;}}
  client.release(damaged);
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!productionEnabled())throw Error('Storage operation requires configured production runtime');
 const servingSha=process.argv.find(arg=>arg.startsWith('--serving='))?.slice(10);
 const action=process.argv.includes('--prepare-request-d77c9ed1')?'prepare':process.argv.includes('--apply-request-d77c9ed1')?'apply':process.argv.includes('--recover-request-d77c9ed1')?'recover':process.argv.includes('--inspect')?'inspect':null;
 const store=openSiteStore();
 try{console.log(JSON.stringify({storageMigration:await runStorageMigration({store,servingSha,action})}));}
 catch(error){console.error('Storage operation failed: '+error.message);process.exitCode=1;}
 finally{await store.close();}
}
