export const SCREEN_STAMP = "m16";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
