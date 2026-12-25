// "Give me a mail address for this" (docs/adr/0022): the whole message has to be that ask, so "write a mail address checker" is not one.
const ASKS = [
  /^(?:give|make|create|get|open)(?: me)? (?:an? |the )?(?:new |temporary |temp )*(?:e-?mail|mail)(?: address| box)(?: (?:for|in) (?:this|that|it|the|a)(?: [\p{L}-]+){0,2})?$/iu,
  /^i need (?:an? )?(?:new |temporary |temp )*(?:e-?mail|mail)(?: address| box)(?: for (?:this|that|it|the|a)(?: [\p{L}-]+){0,2})?$/iu,
  /^(?:дай|дайте|зроби|зробіть|створи|створіть|відкрий|(?:мені )?потрібна|(?:мені )?треба)(?: мені)? (?:нову |нова |тимчасову |тимчасова )*(?:(?:поштову|поштова|електронну|електронна) (?:адресу|адреса|скриньку|скринька|пошту)|адрес[уа] (?:пошти|електронної пошти)|пошт[ау])(?: для (?:цього|цієї|сайту|сайта|реєстрації|нього)(?: [\p{L}-]+){0,2})?$/iu,
];

export const asksMailAddress = (text) => {
  const all = String(text || '').trim();
  if (all.length > 120) return false;
  const t = all.replace(/[.!?]$/, '').replace(/^(?:please|будь ласка),? /iu, '').replace(/,? (?:please|будь ласка)$/iu, '');
  return ASKS.some((re) => re.test(t));
};
