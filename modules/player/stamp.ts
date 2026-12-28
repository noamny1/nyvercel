export const SCREEN_STAMP = "m20";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
