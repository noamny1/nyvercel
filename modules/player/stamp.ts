export const SCREEN_STAMP = "m14";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
