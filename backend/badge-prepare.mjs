import {productionEnabled,openSiteStore} from './production.mjs';
import {checkBadgeAwards} from './badge-awards.mjs';
if(process.env.NF_PREPARE_BADGES!=='yes'||!productionEnabled())throw Error('Explicit production badge setup required');
const store=openSiteStore();
try{const result=await checkBadgeAwards(store,{bootstrap:true});console.log(JSON.stringify({badgeSetup:result}));if(result.deferred)process.exitCode=1;}
finally{await store.close();}
