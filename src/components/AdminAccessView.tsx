'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import { AdminInvitation } from './AdminInvitation';
export interface AdminAccount {id:string;name:string;email:string;role:string}
export function AdminAccessView({accounts,currentEmail=''}:{accounts:AdminAccount[];currentEmail?:string}){
 const router=useRouter();
 const [selected,setSelected]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const active = (account:AdminAccount) => account.role.toLowerCase() === 'owner' || account.role.startsWith('Owner ·');
 const ordered = [...accounts].sort((a,b)=>Number(active(b))-Number(active(a))||a.name.localeCompare(b.name));
 return <>
  <h1 className="text-3xl font-extrabold">Admin Access</h1>
  <p className="my-5 max-w-2xl text-sm leading-7 text-muted">Manage administrator access and invitations. A founder title alone does not grant account access.</p>
  {message&&<p role="status" className="mb-5 text-sm text-nausea">{message}</p>}
  <section aria-label="Founders" className="mb-8 rounded-xl border border-nausea/30 bg-nausea-soft p-5 sm:p-6">
   <h2 className="text-xs font-bold uppercase tracking-widest text-nausea">Founders</h2>
   <ul className="mt-4 grid gap-4 sm:grid-cols-2">{['Tyler Leiss','Micah Mowrey'].map(name=><li key={name} className="flex min-w-0 flex-wrap items-center gap-3"><h3 className="break-words font-bold">{name}</h3><span className="rounded-full border border-nausea/30 px-3 py-1 text-xs font-bold text-nausea">Founder</span></li>)}</ul>
  </section>
  <section aria-label="People and access">
   <h2 className="mb-4 text-xl font-bold">People and access</h2>
   <ul className="grid gap-4 sm:grid-cols-2">{ordered.map(account=><li key={account.id} className="min-w-0 rounded-xl border border-card-border bg-card p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="min-w-0 break-words font-bold">{account.name}</h3>{active(account)&&<span className="shrink-0 rounded-full border border-nausea/30 bg-nausea-soft px-3 py-1 text-xs font-bold text-nausea">Admin</span>}</div>
    <p className="mt-2 break-all text-sm text-muted">{account.email}</p>
    <p className="mt-3 text-sm text-muted">{active(account)?'Administrator access':account.role}</p>
    {selected===account.email?<form className="mt-5 grid gap-3" aria-busy={busy} onSubmit={async event=>{
     event.preventDefault();setBusy(true);setError('');setMessage('');
     try{
      const response=await fetch('/api/admin/access',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:account.email,confirmation})});
      const result=await response.json();
      if(!response.ok){setError(result.error||'Unable to delete access.');return;}
      setSelected('');setConfirmation('');setMessage(`Deleted access for ${account.email}.`);router.refresh();
     }catch{setError('Unable to delete access. Please try again.');}finally{setBusy(false);}
    }}>
     <p className="text-sm leading-6 text-muted">Delete this person from the access list and block administrator access. Historical audit records are retained. You can invite them again later.</p>
     <label className="grid gap-2 text-sm">Type {account.email} to confirm<input required type="email" autoComplete="off" value={confirmation} onChange={event=>setConfirmation(event.target.value)} className="min-h-12 min-w-0 rounded-lg border border-card-border bg-background px-3 text-base"/></label>
     {error&&<p role="alert" className="break-words text-sm text-warning">{error}</p>}
     <div className="flex flex-wrap gap-3"><button disabled={busy||confirmation!==account.email} className="min-h-12 rounded-lg border border-warning px-4 py-3 text-sm font-bold text-warning disabled:opacity-50">{busy?'Deleting…':'Confirm delete'}</button><button type="button" disabled={busy} onClick={()=>{setSelected('');setError('');setConfirmation('');}} className="min-h-12 px-4 py-3 text-sm font-bold text-muted">Cancel</button></div>
    </form>:<button type="button" disabled={busy||account.email.toLowerCase()===currentEmail.toLowerCase()} onClick={()=>{setSelected(account.email);setConfirmation('');setError('');setMessage('');}} className="mt-4 min-h-12 rounded-lg border border-warning/40 px-4 py-3 text-sm font-bold text-warning disabled:opacity-50">{account.email.toLowerCase()===currentEmail.toLowerCase()?'Your current access':'Delete access'}</button>}
   </li>)}</ul>
   <p className="mt-4 text-xs leading-6 text-muted">Micah needs an administrator invitation if his account is not listed with an Admin badge. Pending invitations do not yet have access.</p>
  </section>
  <AdminInvitation />
 </>;
}
