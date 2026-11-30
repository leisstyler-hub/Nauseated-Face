import { headers } from 'next/headers';
import { notFound,redirect } from 'next/navigation';
import { getAdminAuth,ownerSession } from '../../../../backend/admin-auth.mjs';
import { openSiteStore } from '../../../../backend/production.mjs';
import { AdminDataSection } from '@/components/AdminDataSection';
import { AdminAccessView,type AdminAccount } from '@/components/AdminAccessView';
import {listAdministratorAccess} from '../../../../backend/admin-access.mjs';
export default async function AdminSectionPage({params}:{params:Promise<{section:string}>}){
 const auth=getAdminAuth();const session=await ownerSession(auth,await headers());if(!session)redirect('/admin/login');
 const {section}=await params;if(!['sources','imports','storage','access'].includes(section))notFound();
 if(section==='access'){
  const accounts=await listAdministratorAccess(auth.options.database);
  return <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6"><AdminAccessView accounts={accounts as AdminAccount[]} currentEmail={session.user.email}/></section>;
 }
 const store=openSiteStore();
 try{
  const content=section==='sources'
   ? <AdminDataSection section="sources" data={{sources:await store.sourceOperations()}}/>
   : section==='imports'
    ? <AdminDataSection section="imports" data={{runs:await store.recentRuns()}}/>
    : <AdminDataSection section="storage" data={{storage:await store.storageUsage()}}/>;
  return <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">{content}</section>;
 }finally{await store.close();}
}
