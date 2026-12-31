const MEDIA_HOST = "https://pub-1a3f56944da6402ebe82f5a636698389.r2.dev";
const DIRS = ["/safety/", "/slides/", "/ready-slides/", "/logos/", "/decks/", "/people/"];

// Slide files live on R2. Vercel was billing every time a screen downloaded them.
export function hosted(value?: string | null) {
  const url = (value || "").trim();
  if (!url) return "";
  let path = url;
  if (url.startsWith("https://nytv.app/") || url.startsWith("https://www.nytv.app/")) {
    path = url.slice(url.indexOf("/", 8));
  }
  let hash = "";
  const hashAt = path.indexOf("#");
  if (hashAt >= 0) {
    hash = path.slice(hashAt);
    path = path.slice(0, hashAt);
  }
  const queryAt = path.indexOf("?");
  const bare = queryAt >= 0 ? path.slice(0, queryAt) : path;
  const query = queryAt >= 0 ? path.slice(queryAt) : "";
  if (DIRS.some((dir) => bare.startsWith(dir))) return `${MEDIA_HOST}${bare}${query}${hash}`;
  return url;
}
