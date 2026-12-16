import api, { buildBackendUrl } from './api-template';
const ROOT='/api/nho-orientation';
const config={skipHrisCache:true,skipInFlightDeduplication:true};
const staffWrite={headers:{'X-Orientation-Request':'1'}};
const data=async promise=>(await promise).data.data;
export const loadOrientation=signal=>data(api.get(`${ROOT}/staff/config`,{...config,signal}));
export const loadOrientationResults=signal=>data(api.get(`${ROOT}/staff/results`,{...config,signal}));
export const loadCandidateOrientation=(id,signal)=>data(api.get(`${ROOT}/staff/candidates/${encodeURIComponent(id)}`,{...config,signal}));
export const issueOrientationAccess=(id,replace=false)=>data(api.post(`${ROOT}/staff/candidates/${encodeURIComponent(id)}/access`,{replace},staffWrite));
export const revokeOrientationAccess=id=>data(api.post(`${ROOT}/staff/candidates/${encodeURIComponent(id)}/revoke`,{},staffWrite));
export const publishOrientation=(deck,baseVersionId,file)=>{
  const form=new FormData();form.append('config',JSON.stringify(deck));form.append('baseVersionId',baseVersionId||'');if(file)form.append('file',file);
  return data(api.post(`${ROOT}/staff/publish`,form,{headers:{...staffWrite.headers,'Content-Type':'multipart/form-data'}}));
};
export function candidateOrientationLink(token){
  const base=String(import.meta.env.VITE_NHO_PUBLIC_PORTAL_URL||'').trim();
  const url=new URL(base||'/public/applicant-portal',window.location.origin);
  if(url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname)))throw new Error('Configure a secure public NHO portal URL before sharing candidate access.');
  url.hash=`orientation=${token}`;return url.href;
}
export const orientationError=e=>e?.response?.data?.message||e?.message||'Orientation service unavailable.';
export function saveDeckBlob(blob,name='orientation-deck'){
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export async function downloadStaffDeck(name,versionId){const res=await api.get(`${ROOT}/staff/file${versionId?`/${encodeURIComponent(versionId)}`:""}`,{responseType:'blob',skipHrisCache:true,skipInFlightDeduplication:true});saveDeckBlob(res.data,name);}
// Candidate requests use only the scoped access token, never HRIS cookies or the admin axios interceptor.
async function candidateFetch(path,token,options={}){
  const {body,signal}=options;const response=await fetch(buildBackendUrl(`${ROOT}/candidate/${path}`),{method:body?'POST':'GET',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'X-Orientation-Token':token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal});
  if(!response.ok){let message;try{message=(await response.json()).message;}catch{}throw new Error(message||`Orientation request failed (${response.status}).`);}
  return response;
}
export async function loadCandidateSession(token,signal){return (await (await candidateFetch('session',token,{signal})).json()).data;}
export async function submitOrientationCheckpoint(token,stageId,answers){return (await (await candidateFetch('checkpoint',token,{body:{stageId,answers}})).json()).data;}
export async function downloadCandidateDeck(token){const response=await candidateFetch('file',token);const blob=await response.blob();const name=blob.type==='application/pdf'?'orientation-deck.pdf':'orientation-deck.pptx';saveDeckBlob(blob,name);}
