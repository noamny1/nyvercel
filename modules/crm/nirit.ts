export function accountNumbers(value: string) {
  const parts = value.split(/[^\d]+/).map((part) => part.replace(/^0+/, "")).filter((part) => part.length >= 6);
  const joined = value.replace(/\D/g, "").replace(/^0+/, "");
  if (joined.length >= 6 && !parts.includes(joined)) parts.push(joined);
  return parts;
}

export function accountsMatch(left: string, right: string) {
  if (!left || !right) return false;
  if (left === right) return true;
  const short = left.length <= right.length ? left : right;
  const long = left.length <= right.length ? right : left;
  return short.length >= 6 && long.endsWith(short);
}

export function rowMatchesAccounts(accountField: string, incoming: string[]) {
  const own = accountNumbers(accountField);
  return own.some((account) => incoming.some((item) => accountsMatch(account, item)));
}
