export const SCREEN_STAMP = "m19";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
