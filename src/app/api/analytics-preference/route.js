import {consentRequest} from '../../../../backend/analytics-consent.mjs';
export async function POST(request){
 return consentRequest(request,process.env.BETTER_AUTH_SECRET);
}
