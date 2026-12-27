// Which of Steam's own online functions the game of a report used, read from the table of its calls with the rule the app uses for an answer (SteamOnline.kt): the two must say the same.
/** The file of a report that holds the table: a line for each call, with how many times and when. */
export const STEAM_CALLS_FILE = "steam-calls.txt";

/** The calls that are a yes. Not here: getting an interface, preparing the network, asking whether a packet came, a connection straight to an address, or one that does not say how it goes. */
const CALLS: [string, RegExp][] = [
  ["lobby", /^(?:RequestLobbyList|CreateLobby|JoinLobby)(?: .*)?$/],
  ["sockets", /^Steam_Networking_Sockets::(?:Connect(?:P2P|BySteamID|ToHostedDedicatedServer)|CreateListenSocketP2P|CreateHostedDedicatedServer).*$/],
  ["sockets", /^Steam_Networking_Messages::(?:SendMessageToUser|AcceptSessionWithUser).*$/],
  ["p2p", /^Steam_Networking::SendP2PPacket(?: .*)?$/],
];
/** One line of the table: how many times, first and last moment, and the call. */
const LINE = /^ *\d+x +\+ *[\d.]+ s +\+ *[\d.]+ s {2}(.+)$/gm;
/** What comes after this in the text is the table of an earlier run: never read. */
const EARLIER_RUN = "== The run before this one";

/** The codes of what the run of a report shows, in a fixed order, or null when its table is not there (nothing is known, which is not the same as nothing seen). */
export function steamOnlineOfReport(files: Record<string, string>): string[] | null {
  const [table] = (files[STEAM_CALLS_FILE] ?? "").split(EARLIER_RUN, 1);
  const seen = new Set<string>();
  let lines = 0;
  for (const [, call] of table.matchAll(LINE)) {
    lines++;
    for (const [code, says] of CALLS) if (!seen.has(code) && says.test(call)) seen.add(code);
  }
  return lines ? [...new Set(CALLS.map(([code]) => code))].filter((code) => seen.has(code)) : null;
}
