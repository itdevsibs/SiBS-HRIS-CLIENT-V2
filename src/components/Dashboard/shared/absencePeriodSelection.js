export const FIRST_REPORT_DATE = "1900-01-01";
const DAY = 86400000;
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n*DAY).toISOString().slice(0,10);
const valid = day => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
export function periodRange(kind, start, cutoff) {
  if (!valid(start) || !valid(cutoff) || start < FIRST_REPORT_DATE || start > cutoff) return null;
  const date = new Date(`${start}T00:00:00Z`);
  let end = start;
  switch (kind) {
    case "daily": break;
    case "weekly":
      if (date.getUTCDay() !== 1) return null;
      end = addDays(start,6); break;
    case "monthly":
      if (date.getUTCDate() !== 1) return null;
      end = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).toISOString().slice(0,10); break;
    case "yearly":
      if (date.getUTCDate() !== 1 || date.getUTCMonth() !== 0) return null;
      end = `${start.slice(0,4)}-12-31`; break;
    default: return null;
  }
  return { dateFrom:start, dateTo:end < cutoff ? end : cutoff };
}
export function movePeriod(kind, start, direction) {
  if (kind === "daily") return addDays(start,direction);
  if (kind === "weekly") return addDays(start,7*direction);
  const [year,month] = start.split("-").map(Number);
  return new Date(Date.UTC(year+(kind==="yearly"?direction:0),month-1+(kind==="monthly"?direction:0),1)).toISOString().slice(0,10);
}
export const yearChoices = cutoff => Array.from({length:Number(cutoff.slice(0,4))-1899},(_,i)=>({value:String(Number(cutoff.slice(0,4))-i),label:String(Number(cutoff.slice(0,4))-i)}));
export function monthChoices(year,cutoff) {
  return Array.from({length:12},(_,i)=>{
    const value=String(i+1).padStart(2,"0");
    return {value,label:new Intl.DateTimeFormat("en-PH",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2000,i,1))),disabled:`${year}-${value}-01`>cutoff};
  });
}
