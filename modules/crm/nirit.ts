export function accountLines(text: string) {
  return text
    .split(/[\n,;|\t]+/)
    .flatMap((line) => line.trim().split(/\s+/))
    .map((part) => part.trim())
    .filter((part) => /\d(?:\D*\d){3,}/.test(part) && !/^\d{1,6}[.,]\d{2}$/.test(part));
}

export function fingerprints(value: string) {
  const chunks = value.split(/[^\d]+/).filter(Boolean);
  const found = new Set<string>();
  const add = (raw: string) => {
    const number = raw.replace(/^0+/, "");
    if (number.length >= 4 && number.length <= 16) found.add(number);
  };
  chunks.forEach(add);
  const joined = chunks.join("");
  add(joined);
  if (chunks.length >= 3) add(chunks.slice(1).join(""));
  return [...found];
}

export function accountsMatch(left: string, right: string) {
  if (!left || !right) return false;
  if (left === right) return true;
  const short = left.length <= right.length ? left : right;
  const long = left.length <= right.length ? right : left;
  return short.length >= 6 && long.endsWith(short) && long.length - short.length <= 6;
}

export function lineMatchesAccount(accountField: string, line: string) {
  const own = fingerprints(accountField);
  const incoming = fingerprints(line);
  return own.some((account) => incoming.some((item) => accountsMatch(account, item)));
}
