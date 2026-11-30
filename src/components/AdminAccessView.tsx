'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {AdminInvitation} from './AdminInvitation';
export interface AdminAccount {id:string;name:string;email:string;role:string}
type Action = 'delete' | 'revoke' | 'setup' | 'invite';
const isActive = (account:AdminAccount) => account.role.toLowerCase() === 'owner' || account.role.startsWith('Owner ·');
const actionLabel = {delete:'Delete access',revoke:'Revoke access',setup:'Send setup link',invite:'Invite again'};
export function AdminAccessView({accounts,currentEmail=''}:{accounts:AdminAccount[];currentEmail?:string}){
 const router=useRouter();
 const [selected,setSelected]=useState<{email:string;action:Action}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [optimistic,setOptimistic]=useState<{source:AdminAccount[];updates:Record<string,string>}>({source:accounts,updates:{}});
 const updates=optimistic.source===accounts?optimistic.updates:{};
 const ordered=accounts.filter(a=>updates[a.email]!=='deleted').map(a=>({...a,role:updates[a.email]||a.role})).sort((a,b)=>Number(isActive(b))-Number(isActive(a))||a.name.localeCompare(b.name));
 function choose(account:AdminAccount,action:Action){setSelected({email:account.email,action});setError('');setMessage('');}
 async function apply(account:AdminAccount,action:Action){
  if(busy)return;
  setBusy(true);setError('');setMessage('');
  const invitation=action==='setup'||action==='invite';
  try{
   const response=await fetch(invitation?'/api/admin/invitations':'/api/admin/access',{
    method:invitation?'POST':action==='revoke'?'PATCH':'DELETE',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(invitation?{email:account.email,name:account.name,admin:true}:{email:account.email,confirmation:account.email})
   });
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Unable to update access.');
   if(action==='delete'||action==='revoke'||!isActive(account))setOptimistic(previous=>({source:accounts,updates:{...(previous.source===accounts?previous.updates:{}),[account.email]:action==='delete'?'deleted':action==='revoke'?'Revoked':'Invitation pending · Owner'}}));
   setSelected(null);setMessage(action==='delete'?`Deleted access for ${account.email}.`:action==='revoke'?`Revoked access for ${account.email}.`:`Setup email requested for ${account.email}. Ask them to check their inbox and spam folder.`);router.refresh();
  }catch(failure){setError(failure instanceof Error?failure.message:'Unable to update access. Please try again.');}finally{setBusy(false);}
 }
 return <>
  <h1 className="text-3xl font-extrabold">Admin Access</h1>
  <p className="my-5 max-w-2xl text-sm leading-7 text-muted">Manage each person from their tile. Send setup links, revoke access, or remove people from the list.</p>
  {message&&<p role="status" className="mb-5 break-words rounded-xl border border-nausea/30 bg-nausea-soft p-4 text-sm text-nausea">{message}</p>}
  <section aria-label="People and access">
   <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">People and access</h2><a href="#invite-administrator" className="min-h-12 rounded-lg bg-nausea px-4 py-3 text-sm font-bold text-background">Invite administrator</a></div>
   {!ordered.length&&<p className="rounded-xl border border-card-border p-5 text-muted">No people to display. Invite an administrator below.</p>}
   <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">{ordered.map(account=>{
    const self=account.email.toLowerCase()===currentEmail.toLowerCase(),active=isActive(account),revoked=account.role.toLowerCase()==='revoked';
    const action=selected?.email===account.email?selected.action:null;
    const status=active?'Administrator':revoked?'Revoked':account.role.includes('pending')?'Invitation pending':account.role.includes('expired')?'Invitation expired':'No administrator access';
    return <li key={account.id} className="min-w-0 rounded-xl border border-card-border bg-card p-5 sm:p-6">
     <div className="flex items-start gap-3"><span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-nausea-soft font-extrabold text-nausea">{(account.name||account.email).split(/\s+/).map(n=>n[0]).slice(0,2).join('').toUpperCase()}</span><div className="min-w-0"><h3 className="break-words font-bold">{account.name}</h3><p className="mt-1 break-all text-sm text-muted">{account.email}</p></div></div>
     <div className="mt-4 flex flex-wrap gap-2"><span className={`rounded-full border px-3 py-1 text-xs font-bold ${active?'border-nausea/30 bg-nausea-soft text-nausea':'border-card-border text-muted'}`}>{status}</span>{self&&<span className="rounded-full border border-card-border px-3 py-1 text-xs text-muted">You</span>}</div>
     {self?<p className="mt-5 text-sm leading-6 text-muted">Your current access is protected.</p>:<div className="mt-5 grid gap-2">
      <button type="button" disabled={busy} onClick={()=>choose(account,revoked?'invite':'setup')} className="min-h-12 rounded-lg border border-card-border px-3 py-3 text-sm font-bold disabled:opacity-50">{revoked?'Invite again':'Send setup link'}</button>
      {!revoked&&<button type="button" disabled={busy} onClick={()=>choose(account,'revoke')} className="min-h-12 rounded-lg border border-card-border px-3 py-3 text-sm font-bold text-warning disabled:opacity-50">Revoke access</button>}
      <button type="button" disabled={busy} onClick={()=>choose(account,'delete')} className="min-h-12 rounded-lg border border-warning/40 px-3 py-3 text-sm font-bold text-warning disabled:opacity-50">Delete access</button>
     </div>}
     {action&&<form className="mt-4 grid gap-3 border-t border-card-border pt-4" aria-label={`${actionLabel[action]} for ${account.email}`} aria-busy={busy} onSubmit={event=>{event.preventDefault();void apply(account,action);}}>
      <p className="break-words text-sm font-bold">{actionLabel[action]} for {account.name}?</p>
      <p className="break-all text-sm text-muted">{account.email}</p>
      <p className="text-sm leading-6 text-muted">{action==='delete'?'Remove this person from the list and block administrator access. Audit history is retained. You can invite them again later.':action==='revoke'?'Block administrator access and sign out existing local sessions. This person stays in the list as Revoked.':action==='invite'?'Send a new administrator invitation and password setup link. This restores their invitation. An existing verified account can regain access immediately; a new account must finish setup.':'Request a password setup email for this person. They can use it to set or reset their password.'}</p>
      {error&&<p role="alert" className="break-words text-sm text-warning">{error}</p>}
      <div className="grid gap-2"><button autoFocus disabled={busy} className="min-h-12 rounded-lg bg-nausea px-3 py-3 text-sm font-bold text-background disabled:opacity-50">{busy?'Working…':`Confirm ${actionLabel[action].toLowerCase()}`}</button><button type="button" disabled={busy} onClick={()=>{setSelected(null);setError('');}} className="min-h-12 rounded-lg border border-card-border px-3 py-3 text-sm font-bold text-muted">Cancel</button></div>
     </form>}
    </li>;
   })}</ul>
  </section>
  <div id="invite-administrator" className="scroll-mt-6"><AdminInvitation /></div>
  <section aria-label="Founders" className="mb-8 rounded-xl border border-nausea/30 bg-nausea-soft p-5 sm:p-6"><h2 className="text-xs font-bold uppercase tracking-widest text-nausea">Founders</h2><p className="mt-3 text-sm leading-6 text-muted">Founder credit does not grant account access. Administrator access is shown on the person’s tile above.</p><ul className="mt-4 grid gap-4 sm:grid-cols-2">{['Tyler Leiss','Micah Mowrey'].map(name=><li key={name} className="min-w-0 break-words font-bold">{name}<span className="ml-3 text-xs font-normal text-nausea">Founder</span></li>)}</ul></section>
 </>;
}
