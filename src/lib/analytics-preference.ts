export type AnalyticsChoice='allow'|'deny'|'unset'|'loading';
let blocked=false;
let revision=0;
const OPERATION_KEY='nf-analytics-choice-operation';
export const privacyRevision=()=>{try{return revision+':'+localStorage.getItem(OPERATION_KEY);}catch{return String(revision);}};
export function privacySignal(){
 return navigator.doNotTrack==='1'||!!(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl;
}
export function analyticsChoice():AnalyticsChoice{
 try{
  if(blocked||privacySignal()||localStorage.getItem('nf-analytics-opt-out')==='true')return 'deny';
  const value=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('nf-analytics-consent='))?.split('=')[1];
  const parts=value?.split('.');
  if(parts?.length!==4||parts[0]!=='v1'||Number(parts[2])*1000<=Date.now())return 'unset';
  return parts[1]==='allow'?'allow':parts[1]==='deny'?'deny':'unset';
 }catch{return 'deny';}
}
export const subscribePrivacy=(notify:()=>void)=>{
 window.addEventListener('storage',notify);window.addEventListener('nf-privacy',notify);window.addEventListener('focus',notify);
 return()=>{window.removeEventListener('storage',notify);window.removeEventListener('nf-privacy',notify);window.removeEventListener('focus',notify);};
};
export const serverChoice=():AnalyticsChoice=>'loading';
export async function saveAnalyticsChoice(choice:'allow'|'deny'){
 revision++;
 blocked=true;
 try{localStorage.setItem('nf-analytics-opt-out','true');}catch{/* Memory block still applies. */}
 window.dispatchEvent(new Event('nf-privacy'));
 const operation=crypto.randomUUID();
 try{localStorage.setItem(OPERATION_KEY,operation);}catch{throw Error('Could not save your choice in this browser. Analytics stays off.');}
 const apply=async()=>{
  if(localStorage.getItem(OPERATION_KEY)!==operation){blocked=false;return;}
  const response=await fetch('/api/analytics-preference',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({choice})});
  if(!response.ok)throw Error('Could not save your choice. Analytics stays off; please try again.');
  const result=await response.json();
  // A later choice in another tab owns the shared preference, even while waiting.
  if(localStorage.getItem(OPERATION_KEY)!==operation){blocked=false;return;}
  if(result.choice==='allow')localStorage.removeItem('nf-analytics-opt-out');
  blocked=false;
  if(result.choice==='allow'&&analyticsChoice()!=='allow'){blocked=true;throw Error('Your browser did not save the preference. Analytics stays off.');}
 };
 // Serialize response cookie writes across tabs, not just within this document.
 if(navigator.locks)await navigator.locks.request('nf-analytics-choice',apply);
 else if(choice==='deny')await apply();
 else throw Error('Could not save Allow in this browser. Analytics stays off.');
 window.dispatchEvent(new Event('nf-privacy'));
}
