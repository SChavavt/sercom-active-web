// Una cuenta escrita como el sitio escribe sus números: con la coma de los miles desde 1,000 («1,234», «20,000»; hasta
// 999, sin coma). La usan los resúmenes y los mensajes de scripts/scan-dist.mjs, scripts/check-links.mjs y
// scripts/check-markup.mjs, para que los tres escriban igual una misma cuenta.
/** Una cifra con la coma de los miles («20,000»). */
export const thousands = number => number.toLocaleString('en-US');
