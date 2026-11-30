import {getAdminAuth,ownerSession} from '../../../../../backend/admin-auth.mjs';
import {deleteAccessRequest,deleteAdministrator} from '../../../../../backend/admin-access.mjs';

export async function DELETE(request) {
  const auth=getAdminAuth();
  const session=await ownerSession(auth,request.headers);
  return deleteAccessRequest(request,session,values=>deleteAdministrator({...values,database:auth.options.database}));
}

export const PATCH = DELETE;
