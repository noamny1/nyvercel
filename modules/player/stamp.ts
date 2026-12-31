export const SCREEN_STAMP = "m22";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
