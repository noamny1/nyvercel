export const SCREEN_STAMP = "m17";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
