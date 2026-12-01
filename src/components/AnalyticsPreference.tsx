"use client";
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {analyticsChoice,privacySignal,saveAnalyticsChoice,serverChoice,subscribePrivacy} from '@/lib/analytics-preference';

export function PrivacyChoicesLink(){
 return <button type="button" className="min-h-11 text-left text-muted hover:text-foreground underline underline-offset-2" onClick={()=>window.dispatchEvent(new Event('nf-open-privacy'))}>Privacy choices</button>;
}
export function AnalyticsPreference(){
 const choice=useSyncExternalStore(subscribePrivacy,analyticsChoice,serverChoice);
 return <div className="rounded-xl border border-card-border bg-card p-5"><p className="mb-3">Optional analytics: {choice==='loading'?'checking your preference':choice==='allow'?'allowed in this browser':'off in this browser'}.</p><PrivacyChoicesLink /></div>;
}
export function AnalyticsBanner(){
 const path=usePathname();
 const choice=useSyncExternalStore(subscribePrivacy,analyticsChoice,serverChoice);
 const [opened,setOpened]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[height,setHeight]=useState(0);
 const panel=useRef<HTMLElement>(null),first=useRef<HTMLButtonElement>(null),opener=useRef<HTMLElement|null>(null);
 const visible=(!path.startsWith('/admin')&&!path.startsWith('/api')&&path!=='/maintenance')&&(choice==='unset'||opened);
 useEffect(()=>{
  const open=()=>{opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setOpened(true);};
  window.addEventListener('nf-open-privacy',open);return()=>window.removeEventListener('nf-open-privacy',open);
 },[]);
 useEffect(()=>{if(visible&&opened)first.current?.focus();},[visible,opened]);
 useEffect(()=>{
  if(!visible||!panel.current)return;
  const observer=new ResizeObserver(([entry])=>setHeight(entry.target.getBoundingClientRect().height));
  observer.observe(panel.current);return()=>observer.disconnect();
 },[visible]);
 async function choose(next:'allow'|'deny'){
  setBusy(true);setError('');setOpened(true);
  try{await saveAnalyticsChoice(next);setOpened(false);opener.current?.focus();}
  catch(e){setError(e instanceof Error?e.message:'Could not save your choice. Analytics stays off.');}
  finally{setBusy(false);}
 }
 if(!visible)return null;
 return <div style={{height}} className="shrink-0"><section ref={panel} aria-labelledby="analytics-title" aria-describedby="analytics-description" className="fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto border-t border-card-border bg-card p-4 shadow-[0_-8px_32px_#0002] sm:px-6 sm:py-5">
  <div className="mx-auto flex max-w-6xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
   <div className="max-w-2xl"><h2 id="analytics-title" className="text-lg font-bold">Allow optional analytics?</h2><p id="analytics-description" className="mt-1 text-sm leading-6 text-muted">Help us understand how people use Nauseated Face with a browser identifier, visits and selected clicks. You can browse and search either way.</p>
   {choice!=='loading'&&privacySignal()&&<p className="mt-2 text-sm text-muted">Your browser privacy signal keeps optional analytics off.</p>}
   {error&&<p role="alert" className="mt-2 text-sm text-warning">{error}</p>}</div>
   <div className="flex shrink-0 flex-wrap items-center gap-3"><div className="grid w-full grid-cols-2 gap-3 sm:w-auto"><button ref={first} type="button" disabled={busy||privacySignal()} onClick={()=>void choose('allow')} className="min-h-12 rounded-lg border border-nausea bg-card px-5 font-bold text-nausea disabled:opacity-50">Allow</button><button type="button" disabled={busy} onClick={()=>void choose('deny')} className="min-h-12 rounded-lg border border-nausea bg-card px-5 font-bold text-nausea disabled:opacity-50">No thanks</button></div><Link href="/privacy" className="min-h-11 content-center text-sm text-muted underline underline-offset-2">Privacy details</Link>{busy&&<span role="status" className="text-sm text-muted">Saving…</span>}</div>
  </div>
 </section></div>;
}
