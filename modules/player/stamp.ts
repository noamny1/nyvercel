export const SCREEN_STAMP = "m18";

export function screenToken(revision: number) {
  return `${revision}-${SCREEN_STAMP}`;
}
