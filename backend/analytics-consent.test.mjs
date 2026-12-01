import test from 'node:test';
import assert from 'node:assert/strict';
import { trafficRequest } from './traffic.mjs';

const key='synthetic-consent-secret-at-least-32-characters';
const body={eventId:'11111111-1111-4111-8111-111111111111',category:'home'};
const request=(cookie='')=>new Request('https://site.test/api/traffic',{method:'POST',headers:{origin:'https://site.test','content-type':'application/json',cookie},body:JSON.stringify(body)});
test('absent consent and legacy visitor cookies cannot write events',async()=>{
 let writes=0;
 for(const cookie of ['', 'nf-visitor=legacy', 'nf-analytics-consent=allow']){
  const response=await trafficRequest(request(cookie),key,async()=>writes++);
  assert.equal(response.status,204);
  assert.match(response.headers.get('set-cookie'),/nf-visitor=;.*Max-Age=0/);
 }
 assert.equal(writes,0);
});
import {signConsent,readConsent,consentRequest,CONSENT_AGE} from './analytics-consent.mjs';
test('valid consent permits collection, denial, expiry and tampering block it',async()=>{
 const value=signConsent('allow',key);let writes=0;
 assert.equal(readConsent(value,key),'allow');
 for(const consent of [signConsent('deny',key),signConsent('allow',key,Date.now()-(CONSENT_AGE+1)*1000),value+'x']){
  await trafficRequest(request('nf-analytics-consent='+consent),key,async()=>writes++);
 }
 assert.equal(writes,0);
 const response=await trafficRequest(request('nf-analytics-consent='+value+'; nf-visitor='+signVisitor(body.eventId,key)),key,async()=>writes++);
 assert.equal(writes,1);assert.equal(response.headers.get('set-cookie'),null);
});
test('preference endpoint is same-origin, exact-choice only and withdrawal clears identifier',async()=>{
 const req=(choice,extra={})=>new Request('https://site.test/api/analytics-preference',{method:'POST',headers:{origin:'https://site.test','content-type':'application/json',...extra},body:JSON.stringify(choice)});
 for(const choice of ['allow','deny']){
  const response=await consentRequest(req({choice}),key);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{choice});
  const cookies=response.headers.getSetCookie();
  assert.match(cookies[0],/Max-Age=15552000/);assert.match(cookies[0],/SameSite=Lax; Secure/);
  assert.equal(readConsent(cookies[0].split(';')[0].split('=')[1],key),choice);
  assert.match(cookies[1],choice==='deny'?/nf-visitor=;.*Max-Age=0/:/nf-visitor=.+HttpOnly/);
 }
 assert.equal((await consentRequest(req({choice:'allow'},{origin:'https://evil.test'}),key)).status,403);
 for(const value of [null,{}, {choice:'yes'}, {choice:'allow',tracking:'extra'}])assert.equal((await consentRequest(req(value),key)).status,400);
 for(const signal of [{'dnt':'1'},{'sec-gpc':'1'}])assert.deepEqual(await (await consentRequest(req({choice:'allow'},signal),key)).json(),{choice:'deny'});
 assert.equal((await consentRequest(req({choice:'allow'}),'')).status,503);
});
import {signVisitor} from './traffic.mjs';
test('late traffic response cannot restore identifier after completed refusal',async()=>{
 let release,started;
 const waiting=new Promise(resolve=>{started=resolve;});
 const held=new Promise(resolve=>{release=resolve;});
 const cookie='nf-analytics-consent='+signConsent('allow',key)+'; nf-visitor='+signVisitor(body.eventId,key);
 const pending=trafficRequest(request(cookie),key,async()=>{started();await held;});
 await waiting;
 const deny=await consentRequest(new Request('https://site.test/api/analytics-preference',{method:'POST',headers:{origin:'https://site.test','content-type':'application/json'},body:JSON.stringify({choice:'deny'})}),key);
 assert.match(deny.headers.get('set-cookie'),/nf-visitor=;.*Max-Age=0/);
 release();const response=await pending;
 assert.equal(response.headers.get('set-cookie'),null);
});
