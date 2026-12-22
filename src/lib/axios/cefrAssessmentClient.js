import axios from 'axios';
const raw=import.meta.env?.VITE_API_URL||import.meta.env?.VITE_API_BASE_URL||'http://localhost:5001';
export const cefrApiBaseUrl=String(raw).trim().replace(/\/+$/,'').replace(/\/api$/,'');
export const cefrPublicPath='/api/public-assessment/cefr';
// CEFR uses a separate HttpOnly, path-scoped candidate cookie. Never send the
// candidate through HRIS login/logout interceptors or store a bearer in a URL.
const client=axios.create({baseURL:cefrApiBaseUrl,withCredentials:true,timeout:20000,
  headers:{'X-SiBS-CEFR':'1'}});
export const cefrRegister=async body=>(await client.post(cefrPublicPath+'/register',body)).data.data;
export const cefrRead=async id=>(await client.get(cefrPublicPath+'/session/'+encodeURIComponent(id))).data.data;
export const cefrWrite=async(id,action,body={})=>(await client.post(cefrPublicPath+'/session/'+encodeURIComponent(id)+'/'+action,body)).data.data;
export function cefrKeepaliveActivity(id,type){
  return fetch(cefrApiBaseUrl+cefrPublicPath+'/session/'+encodeURIComponent(id)+'/activity',{
    method:'POST',credentials:'include',keepalive:true,
    headers:{'Content-Type':'application/json','X-SiBS-CEFR':'1'},body:JSON.stringify({type}),
  }).catch(()=>{});
}
