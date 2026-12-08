// Recover only an expired/missing snapshot, not an unknown route or account.
export function isRecoverableReportSnapshot(error){
 const {status,data}=error?.response??{};
 return status===404&&(data?.code==="HR_REPORT_SNAPSHOT_UNAVAILABLE"||
  (!data?.code&&data?.message==="Report expired or unavailable. Generate it again."));
}
export function restoredAccount(report,accountId){
 const a=report?.workforce?.accounts?.find(a=>String(a.accountId)===String(accountId)&&a.rate!=null);
 if(!a||!report?.window?.completedThrough)return null;
 return {accountId:a.accountId,label:a.label,value:a.rate,absent:a.absent};
}
export function sameReportCoverage(a,b){
 return ["period","from","to","through","completedThrough"].every(k=>a?.[k]===b?.[k]);
}
