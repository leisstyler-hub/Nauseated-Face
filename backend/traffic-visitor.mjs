import {createHmac,timingSafeEqual} from 'node:crypto';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function signVisitor(id,key){return id+'.'+createHmac('sha256',key).update('traffic:'+id).digest('hex');}
export function readVisitor(value,key){
 if(!value||!key)return null;
 const [id,signature]=value.split('.');if(!UUID.test(id??'')||!/^[a-f0-9]{64}$/.test(signature??''))return null;
 const expected=Buffer.from(signVisitor(id,key).split('.')[1]);const actual=Buffer.from(signature);
 return timingSafeEqual(expected,actual)?id:null;
}
