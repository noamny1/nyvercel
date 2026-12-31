export const SCREEN_STAMP = "m21";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
