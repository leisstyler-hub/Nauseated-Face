import {signVisitor} from './traffic-visitor.mjs';
import {randomUUID,createHmac,timingSafeEqual} from 'node:crypto';
export const CONSENT_COOKIE='nf-analytics-consent';
export const CONSENT_AGE=180*24*60*60;
export const cookieValue=(headers,name)=>(headers.get('cookie')??'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1);
const signature=(value,key)=>createHmac('sha256',key).update('analytics-consent:'+value).digest('hex');
export function signConsent(choice,key,now=Date.now()){
 const value=`v1.${choice}.${Math.floor(now/1000)+CONSENT_AGE}`;
 return `${value}.${signature(value,key)}`;
}
export function readConsent(value,key,now=Date.now()){
 if(!value||!key||key.length<32)return null;
 const parts=value.split('.');
 if(parts.length!==4||parts[0]!=='v1'||!['allow','deny'].includes(parts[1])||!/^\d{10}$/.test(parts[2])||!/^[a-f0-9]{64}$/.test(parts[3]))return null;
 const expiry=Number(parts[2]),seconds=Math.floor(now/1000);
 if(expiry<=seconds||expiry>seconds+CONSENT_AGE)return null;
 return timingSafeEqual(Buffer.from(signature(parts.slice(0,3).join('.'),key)),Buffer.from(parts[3]))?parts[1]:null;
}
export const clearVisitor=url=>`nf-visitor=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${new URL(url).protocol==='https:'?'; Secure':''}`;
export async function consentRequest(request,key){
 const headers=new Headers({'Cache-Control':'no-store'});
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Invalid request origin'},{status:403,headers});
 if(!key||key.length<32)return Response.json({error:'Privacy choices unavailable. Analytics stays off.'},{status:503,headers});
 try{
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw Error();
  const raw=await request.text();if(raw.length>128)throw Error();
  const body=JSON.parse(raw);
  if(!body||Object.keys(body).length!==1||!['allow','deny'].includes(body.choice))throw Error();
  const choice=(request.headers.get('dnt')==='1'||request.headers.get('sec-gpc')==='1')?'deny':body.choice;
  headers.append('Set-Cookie',`${CONSENT_COOKIE}=${signConsent(choice,key)}; Path=/; Max-Age=${CONSENT_AGE}; SameSite=Lax${new URL(request.url).protocol==='https:'?'; Secure':''}`);
  // Only preference responses issue identifiers. Late event responses cannot undo withdrawal.
  headers.append('Set-Cookie',choice==='deny'?clearVisitor(request.url):`nf-visitor=${signVisitor(randomUUID(),key)}; Path=/; Max-Age=${CONSENT_AGE}; HttpOnly; SameSite=Lax${new URL(request.url).protocol==='https:'?'; Secure':''}`);
  return Response.json({choice},{headers});
 }catch{return Response.json({error:'Invalid privacy choice'},{status:400,headers});}
}
