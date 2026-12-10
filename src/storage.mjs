export function read(key,fallback,storage=globalThis.localStorage) {
  try { return JSON.parse(storage.getItem('phystris.'+key)) ?? fallback; }
  catch { return fallback; }
}
export function write(key,value,storage=globalThis.localStorage) {
  try { storage.setItem('phystris.'+key,JSON.stringify(value)); }
  catch { /* Storage may be unavailable in private contexts. */ }
}
export const defaults={sensitivity:1,mirrored:true,upper:true,repeat:125,sound:.75,music:.2,reduced:false};
