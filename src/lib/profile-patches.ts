import {openSiteStore,savedStorageEnabled} from '../../backend/production.mjs';
import {readProfilePatchHistory} from '../../backend/badge-awards.mjs';
import type {PatchHistory,RestaurantProfileData} from './profile';

export async function getProfilePatchHistory(profile:RestaurantProfileData):Promise<PatchHistory> {
  if(!savedStorageEnabled())return {supported:false,available:false,patches:[]};
  const store=openSiteStore();
  try{return await readProfilePatchHistory(store,profile);}
  catch {console.error('Badge history read unavailable');return {supported:profile.jurisdictionId==='wa-king',available:false,patches:[]};}
  finally {await store.close();}
}
