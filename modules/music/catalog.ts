export type Track = { title: string; url: string };

export const PLAYLISTS = [
  { id: "spa", name: "ספא", text: "נגינה רגועה בלי מילים, ללובי שקט." },
  { id: "country", name: "קאנטרי", text: "נגינה אינסטרומנטלית קלילה, בלי שירה." },
  { id: "jazz", name: "ג'אז רך", text: "נגינה אינסטרומנטלית לרקע, בלי שירה." },
  { id: "classical", name: "קלאסי", text: "באך לפסנתר, בלי מילים." },
  { id: "lounge", name: "טרקלין", text: "מוזיקת רקע רגועה לטרקלין, בלי מילים." },
] as const;

export type PlaylistId = (typeof PLAYLISTS)[number]["id"];

// CC0 / public domain, hosted on archive.org. Never link incompetech.com.
const BACH = "https://archive.org/download/J.S.-Bach-Open-Goldberg-Variations-BWV-988-Piano/";
const SOLO = "https://archive.org/download/talons-trashy-treasure-trove-soloist/soloist/";
const ORCH = "https://archive.org/download/talons-trashy-treasure-trove-orchestral/orchestral/";

function bach(title: string, file: string): Track {
  return { title, url: BACH + file };
}

function solo(title: string, file: string): Track {
  return { title, url: SOLO + encodeURIComponent(file) };
}

function orch(title: string, file: string): Track {
  return { title, url: ORCH + encodeURIComponent(file) };
}

const classical: Track[] = [
  bach("Goldberg Aria", "Aria-1080650953.mp3"),
  bach("Goldberg Variation 1", "Variatio1A1Clav.-792499078.mp3"),
  bach("Goldberg Variation 2", "Variatio2A1Clav.-1322584968.mp3"),
  bach("Goldberg Variation 3", "Variatio3A1Clav.CanoneAllUnisuono-2791475855.mp3"),
  bach("Goldberg Variation 4", "Variatio4A1Clav.-4053103211.mp3"),
  bach("Goldberg Variation 5", "Variatio5A1Ovvero2Clav.-4200738131.mp3"),
  bach("Goldberg Variation 6", "Variatio6A1Clav.CanoneAllaSeconda-3351396888.mp3"),
  bach("Goldberg Variation 7", "Variatio7A1Ovvero2Clav.-3857639898.mp3"),
  bach("Goldberg Variation 8", "Variatio8A2Clav.-386617659.mp3"),
  bach("Goldberg Variation 9", "Variatio9A1Clav.CanoneAllaTerza-3608558039.mp3"),
  bach("Goldberg Variation 10", "Variatio10A1Clav.Fughetta-1360164897.mp3"),
  bach("Goldberg Variation 11", "Variatio11A2Clav.-2609472463.mp3"),
  bach("Goldberg Variation 12", "Variatio12CanoneAllaQuarta-1514212914.mp3"),
  bach("Goldberg Variation 13", "Variatio13A2Clav.-2125832802.mp3"),
  bach("Goldberg Variation 14", "Variatio14A2Clav.-3188063967.mp3"),
  bach("Goldberg Variation 15", "Variatio15A1Clav.CanoneAllaQuinta-1244337539.mp3"),
  bach("Goldberg Variation 16", "Variatio16A1Clav.Ouverture-3479495388.mp3"),
  bach("Goldberg Variation 17", "Variatio17A2Clav.-715525662.mp3"),
  bach("Goldberg Variation 18", "Variatio18A1Clav.CanoneAllaSexta-3785090213.mp3"),
  bach("Goldberg Variation 19", "Variatio19A1Clav.-675318957.mp3"),
  bach("Goldberg Variation 20", "Variatio20A2Clav.-1917443499.mp3"),
  bach("Goldberg Variation 21", "Variatio21CanoneAllaSettima-1070668251.mp3"),
  bach("Goldberg Variation 22", "Variatio22A1Clav.-670515780.mp3"),
  bach("Goldberg Variation 23", "Variatio23A2Clav.-2727101389.mp3"),
  bach("Goldberg Variation 24", "Variatio24A1Clav.CanoneAllOttava-2954348176.mp3"),
  bach("Goldberg Variation 26", "Variatio26A2Clav.-4091693773.mp3"),
  bach("Goldberg Variation 29", "Variatio29A1Ovvero2Clav.-3010614823.mp3"),
  bach("Goldberg Variation 30", "Variatio30A1Clav.Quodlibet-4143147353.mp3"),
  bach("Goldberg Aria da capo", "AriaDaCapoEFine-3936434367.mp3"),
];

const tracks: Record<PlaylistId, Track[]> = {
  spa: [
    bach("Goldberg Aria", "Aria-1080650953.mp3"),
    bach("Goldberg Variation 13", "Variatio13A2Clav.-2125832802.mp3"),
    bach("Goldberg Variation 15", "Variatio15A1Clav.CanoneAllaQuinta-1244337539.mp3"),
    bach("Goldberg Variation 21", "Variatio21CanoneAllaSettima-1070668251.mp3"),
    bach("Goldberg Aria da capo", "AriaDaCapoEFine-3936434367.mp3"),
    orch("Sway", "00 - Orchestral - Sway.mp3"),
    orch("Hues", "00 - Orchestral - Hues.mp3"),
    orch("Take a Break", "00 - Orchestral - Take a break.mp3"),
    orch("Fated", "00 - Orchestral - Fated.mp3"),
    orch("Fallow Through", "00 - Orchestral - Fallow Through.mp3"),
    solo("Adrift", "00 - Soloist - Adrift.mp3"),
    solo("With Eyes, With Hearts", "00 - Soloist - With Eyes, With Hearts.mp3"),
  ],
  country: [
    solo("Ten Penny Train", "00 - Soloist - Ten penny Train.mp3"),
    solo("As Are Absurd", "00 - Soloist - As are absurd.mp3"),
    solo("Little Quickfire", "00 - Soloist - little quickfire.mp3"),
    solo("The Last Time We First See", "00 - Soloist - The last time we first see.mp3"),
    orch("Take a Step", "00 - Orchestral - Take a Step.mp3"),
    orch("Farthest Shore", "00 - Orchestral - Farthest shore.mp3"),
    orch("The Mariner", "00 - Orchestral - The Mariner.mp3"),
  ],
  jazz: [
    solo("Blues It", "00 - Soloist - Blues It.mp3"),
    solo("Improv 5062", "00 - Soloist - Improv number 5,062.mp3"),
    solo("Ode to the Keys", "00 - Soloist - ode To FL keys.mp3"),
    solo("Slave to Music", "00 - Soloist - Slave to music.mp3"),
    solo("Where Did It Go", "00 - Soloist - Where did it go.mp3"),
    solo("Hide and Seek", "00 - Soloist - Hide and seek.mp3"),
    solo("Sides of the Same Coin", "00 - Soloist - sides of the same coin.mp3"),
    solo("Tears of Oil", "00 - Soloist - Tears Of oil.mp3"),
  ],
  classical,
  lounge: [
    orch("Sound Night", "00 - Orchestral - W-Sound Night.mp3"),
    orch("Tin Man Tales", "00 - Orchestral - Tin man tales.mp3"),
    orch("Fallowing", "00 - Orchestral - fallowing.mp3"),
    orch("A Whole Lot Want Nothin", "00 - Orchestral - A whole lot want nothin.mp3"),
    orch("The Morose", "00 - Orchestral - The Morose.mp3"),
    bach("Goldberg Variation 19", "Variatio19A1Clav.-675318957.mp3"),
    bach("Goldberg Variation 4", "Variatio4A1Clav.-4053103211.mp3"),
    bach("Goldberg Variation 30", "Variatio30A1Clav.Quodlibet-4143147353.mp3"),
    solo("Adrift", "00 - Soloist - Adrift.mp3"),
    solo("With Eyes, With Hearts", "00 - Soloist - With Eyes, With Hearts.mp3"),
  ],
};

const PLAYLIST_IDS = new Set<string>(PLAYLISTS.map((playlist) => playlist.id));

export function tracksFor(playlist: string) {
  if (!playlist || playlist === "off") return [];
  const seen = new Set<string>();
  const list: Track[] = [];
  for (const id of playlist.split(",")) {
    const key = id.trim();
    if (!(key in tracks)) continue;
    for (const track of tracks[key as PlaylistId]) {
      if (seen.has(track.url)) continue;
      seen.add(track.url);
      list.push(track);
    }
  }
  return list;
}

export function normalizePlaylists(values: string[]) {
  const ids = [...new Set(values.filter((value) => PLAYLIST_IDS.has(value)))];
  return ids.length ? ids.join(",") : "off";
}
