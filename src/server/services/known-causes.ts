// The causes that are already understood: a finding whose code is here is said to be known, with what is done about it. A cause found once is recognised in every later report.
// Add a line when an investigation ends. [status]: "fixed" (a repatch or an update brings the fix), "open" (understood, nothing done yet), "not ours" (the game, the device or the store; nothing GamePort can change).
export type KnownCause = { status: "fixed" | "open" | "not ours"; title: string; note: string };

export const KNOWN_CAUSES: Record<string, KnownCause> = {
  OBB_ORIGINAL_PACKAGE_PATH: { status: "fixed", title: "The game reads its expansion files under the name of its original package", note: "The layer redirects those paths since the fix of Forefront; a game patched before it needs a repatch." },
  ANR_INPUT_TIMEOUT: { status: "fixed", title: "A permission window takes the focus while the game starts (ANR)", note: "The hook answers the permission request itself when it can; a game patched before it needs a repatch." },
  PICO_STORE_REFUSAL: { status: "fixed", title: "The store of the device refuses a re-signed game it sells (illegal signature)", note: "The name and icon disguise of GamePort avoids it; the game must be repatched with it." },
  ENGINE_RENDERGRAPH_EXCEPTION_LOOP: { status: "open", title: "Unity URP render graph throws an exception on every frame", note: "Seen on Getaway Storm: a black or broken image and a low frame rate; the post-processing tip helps." },
  PICO_VULKAN_DRIVER_CRASH: { status: "not ours", title: "Null dereference inside the Pico Vulkan driver", note: "The same fault address in several reports on Pico 4: the driver, not the game or GamePort." },
  GAME_BUILD_TOO_OLD: { status: "open", title: "The game itself refuses an old build", note: "Its own check wants a newer build than the one available for this device." },
  ENCRYPTED_TICKET_REFUSED: { status: "not ours", title: "The online service checks the publisher's encrypted ticket", note: "Not something GamePort can produce: the game stays playable offline only." },
  META_ENTITLEMENT_FAILED: { status: "open", title: "The game checks its purchase on Meta\u0027s store and refuses", note: "Seen on Vermillion: the game asks Meta\u0027s platform whether the account owns it there, then shows its own refusal screen. It may also check the signature of its file. No bypass by default (decision taken for Metro Awakening)." },
  PHOTON_CONNECT_LOOP: { status: "open", title: "Photon connects then disconnects in a loop (DisconnectByClientLogic)", note: "Seen on Gorilla Tag; the reason is decided by the game's own client logic." },
};
