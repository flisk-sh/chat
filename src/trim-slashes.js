// "/shop/x//" as "/shop/x". Not /\/+$/: on an address with thousands of slashes in the middle that starts again at each one, and
// 16,000 of them took 177 ms, where a free Worker has about 10.
export function trimSlashes(path) {
  const s = String(path ?? '');
  let end = s.length;
  while (end > 0 && s[end - 1] === '/') end--;
  return s.slice(0, end);
}
