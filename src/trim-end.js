// Cut trailing characters that are in `chars`. A plain loop, so it runs in linear time on any input, where a
// trailing-class regex can backtrack quadratically (SonarCloud S8786).
export function trimEndChars(s, chars) {
  let end = s.length;
  while (end > 0 && chars.includes(s[end - 1])) end--;
  return s.slice(0, end);
}
