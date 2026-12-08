// Use the generated report's filters and completed cutoff, not its cache ID.
export function accountAbsenceParams(query,account,window,refresh=false){
 return {period:query.period,date:query.date,half:query.half,reportAccountId:query.accountId??"",
  departmentId:query.departmentId??"",accountId:String(account.accountId),completedThrough:window.completedThrough,
  ...(refresh?{refresh:"1"}:{})};
}
export function accountAbsenceReconciliation(data,account){
 if(data?.status!=="complete"||account?.complete!==true||!Number.isFinite(account.absent)||!Number.isFinite(data.verifiedDays))return "unknown";
 return data.verifiedDays===account.absent?"match":"mismatch";
}
