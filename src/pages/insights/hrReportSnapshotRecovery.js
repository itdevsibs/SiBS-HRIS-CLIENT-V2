// Recover only an expired/missing snapshot, not an unknown route or account.
export function isRecoverableReportSnapshot(error){
 const {status,data}=error?.response??{};
 return status===404&&(data?.code==="HR_REPORT_SNAPSHOT_UNAVAILABLE"||
  (!data?.code&&data?.message==="Report expired or unavailable. Generate it again."));
}
export function restoredAccount(report,accountId){
 const a=report?.workforce?.accounts?.find(a=>String(a.accountId)===String(accountId));
 if(!a||!report?.window?.completedThrough||(report.workforce.basis!=="hris"&&a.rate==null&&!(a.absent>0)))return null;
 return {accountId:a.accountId,label:a.label,value:a.rate,absent:a.absent,complete:a.complete,basis:report.workforce.basis};
}
export function sameReportCoverage(a,b){
 return ["period","from","to","through","completedThrough"].every(k=>a?.[k]===b?.[k]);
}


// Coalesce concurrent recovery requests (modal, status and AI) for one report.
export function createReportRecovery(){
 let flight=null;
 return {
  cancel(){flight?.controller.abort();flight=null;},
  run(id,load){
   if(flight?.id===id)return flight.promise;
   flight?.controller.abort();
   const controller=new AbortController(),entry={id,controller};
   entry.promise=Promise.resolve().then(()=>load(controller.signal)).finally(()=>{if(flight===entry)flight=null;});
   flight=entry;
   return entry.promise;
  }
 };
}
