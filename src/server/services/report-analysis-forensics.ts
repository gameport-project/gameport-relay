// Rules for the files added with 0.11: crash-forensics.txt, ticket-events.txt, game-own-log.txt (and its -prev). Plain JS-compatible TypeScript.
const mk = (code, confidence, evidence, todo, blocking = true, relates = []) => ({ code, confidence, kind: "cause", blocking, evidence: evidence.filter(Boolean), todo, relates });
const clip = (s, n = 180) => (s || "").trim().slice(0, n);
/** "MM-DD HH:MM:SS" of the first 18 characters of a line (the hook's own prefix), as seconds in the year, or null. */
const stamp = (line) => {
  const m = line.match(/^(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)/);
  return m ? ((Number(m[1]) * 31 + Number(m[2])) * 86400 + Number(m[3]) * 3600 + Number(m[4]) * 60 + Number(m[5])) : null;
};
const OWNER: [RegExp, string][] = [
  [/libgameport|libsteam_api.*gameport|gameport/i, "GamePort's own code (layer, shim or hook)"],
  [/libil2cpp|libunity|libmono|libmain\.so/i, "the Unity engine or the game's scripts"],
  [/libUnreal|libUE4|libUE5/i, "the Unreal engine"],
  [/libvulkan|libGLES|libEGL|libvkdriver|libpvr|libadreno|libGLESv/i, "the graphics driver"],
  [/libopenxr|libxr|libovr|libpxr|libMetaXR/i, "the OpenXR runtime or the platform SDK"],
  [/libc\.so|libart|libbase|libnative/i, "the Android system"],
];
const ownerOf = (module): string => (OWNER.find(([rx]) => rx.test(module)) ?? [null, "the game's own library"])[1] as string;

export function forensicsFindings(files) {
  const out = [];
  const fx = files["crash-forensics.txt"] || "";
  const tk = files["ticket-events.txt"] || "";
  const own = (files["game-own-log.txt"] || "") + "\n" + (files["game-own-log-prev.txt"] || "");
  // 1. Where the native crash is: first frame, its module, offset and BuildId, who owns it.
  const head = fx.match(/call stack printed in ([^:\n]+): signal (\d+) \((\w+)\)(?:, code ([^,\n]+))?, fault address (\S+?)(?:, thread (.*))?$/m);
  const top = fx.match(/^\s*#00 pc 0x([0-9a-f]+) (\S+)(?:\s+(.*?))?(?:\s+BuildId: ([0-9a-f]+))?\s*$/m);
  if (head && top) {
    const owner = ownerOf(top[2]);
    const abort = clip((fx.match(/abort message: (.*)/) || [])[1]);
    out.push(mk("NATIVE_CRASH_LOCATED", "high", [`signal ${head[2]} (${head[3]}) fault address ${head[5]}${head[6] ? " thread " + head[6] : ""}`, `top frame: ${top[2]} +0x${top[1]}${top[3] ? " " + clip(top[3], 80) : ""}${top[4] ? " BuildId " + top[4] : ""}`, `owner: ${owner}`, abort ? "abort message: " + abort : null],
      owner.startsWith("GamePort") ? "a fault in GamePort's own code: fix first, the symbol file of this BuildId gives the line" : "resolve the offset with the symbol file of this BuildId; compare the module+offset across players (same offset = same bug)", true, ["NATIVE_CRASH"]));
  }
  // 2. How Android ended the newest run, and how long the game had been silent.
  const run = fx.match(/^run 1 \(newest first\): ended (.*?), pid (\S+), reason (\S+), status (\S+), importance (\S+)/m);
  if (run) {
    const silence = Number((fx.match(/last sign of the game before the end: (\d+) s before/) || [])[1]);
    const [, ended, , reason, status] = run;
    const evidence = [`ended ${ended}, reason ${reason}, status ${status}`, Number.isFinite(silence) ? `silent for ${silence} s before the end` : null];
    if (reason === "ANR") out.push(mk("EXIT_ANR", "high", evidence, "the system declared the game not responding: read the trace in crash-forensics.txt for the blocked thread", true));
    else if (reason === "CRASH_NATIVE" || reason === "CRASH") out.push(mk("EXIT_CRASH", "high", evidence, "see NATIVE_CRASH_LOCATED, or the exception in the game's own log", true));
    else if (reason === "SIGNALED" && status === "9" && Number.isFinite(silence) && silence <= 2) out.push(mk("EXIT_KILLED_WHILE_ACTIVE", "medium", evidence, "killed (SIGKILL) while it was still talking: the system (memory, store check) or the player, not the game; check importance and the Pico store refusal", true));
    else if ((reason === "EXIT_SELF" || reason === "SIGNALED") && Number.isFinite(silence) && silence >= 60) out.push(mk("EXIT_AFTER_LONG_SILENCE", "medium", evidence, "the process was frozen long before it ended: a hang, then a close by the player or the system", true));
    else if (reason === "EXIT_SELF" && Number.isFinite(silence) && silence <= 2) out.push(mk("EXIT_SELF_ABRUPT", "medium", evidence, "the game quit by itself while active: read the last lines of the game's own log (refusal, fatal error)", true));
  }
  // 3. Ticket events.
  const ev: any[] = tk.split("\n").filter((l) => /kind=/.test(l)).map((l) => {
    const f = Object.fromEntries([...l.matchAll(/(\w+)=(\S*)/g)].map((m) => [m[1], m[2]]));
    return { line: l, t: stamp(l), ...f };
  });
  const reused = ev.filter((e) => e.sameAsLast === "yes" && Number(e.sinceLastMs) > 30000);
  if (reused.length) out.push(mk("TICKET_REUSED_AFTER_PAUSE", "medium", [clip(reused[0].line), `${reused.length} request(s) got the identical ticket after a pause of 30 s or more`], "a service that accepts a ticket once refuses the same one later: GamePort must hand a fresh ticket after a pause", false, ["AUTH_REFUSED"]));
  const bad = ev.filter((e) => e.answer && !["ok"].includes(e.answer));
  if (bad.length) out.push(mk("TICKET_NOT_GIVEN", "high", [clip(bad[0].line), `${bad.length} request(s) answered ${[...new Set(bad.map((e) => e.answer))].join("/")}`], "the game asked for a ticket for a service and GamePort did not give one: the sign-in cannot succeed", false, ["AUTH_REFUSED"]));
  const slow = ev.filter((e) => Number(e.tookMs) > 3000);
  if (slow.length) out.push(mk("TICKET_SLOW", "low", [clip(slow[0].line)], "GamePort took more than 3 s to answer: a sign-in timeout is possible", false));
  // 4. The game's own log.
  const auth = own.match(/^.*(CustomAuthenticationFailed|InvalidAuthenticationToken|AuthenticationFailed|Shutting down Fusion Runner: \w+|Server shutdown: \w+|ShutdownReason\.?\w*|PlayFab[^\n]*(?:error|Error|failed)|Mothership[^\n]*(?:Error|Failed)|\bEOS[^\n]*(?:Fail|Error)|Unauthorized|HTTP[ /0-9.]* (?:401|403)|status(?: code)?[:= ]+(?:401|403))[^\n]*$/m);
  let authLine = null;
  if (auth) {
    authLine = auth[0];
    const when = stamp(authLine);
    const near = when === null ? null : ev.filter((e) => e.t !== null && e.t <= when && when - e.t <= 10).pop();
    out.push(mk("AUTH_REFUSED", "high", [clip(authLine), near ? `the last ticket before it, ${when - near.t} s earlier: ${clip(near.line, 140)}` : ev.length ? "no ticket request in the 10 s before it" : "no ticket event at all in this run"],
      near ? (near.sameAsLast === "yes" ? "the ticket before the refusal was identical to the one before it: stale ticket, see TICKET_REUSED_AFTER_PAUSE" : "a fresh ticket was given and refused: the service rejects what GamePort builds (identity, encryption), or the account") : "the game did not ask for a ticket: its sign-in does not go through Steam", false, ["RUNS_BUT_ONLINE_AUTH_FAILS"]));
  }
  const exc = [...own.matchAll(/^(?:[^\n]*?[ \t])?((?:[A-Z]\w*\.)*[A-Z]\w*Exception): ([^\n]{0,140})/gm)];
  if (exc.length) {
    const counts: Record<string, number> = {};
    for (const m of exc) counts[m[1]] = (counts[m[1]] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const first = exc[0];
    out.push(mk("OWN_LOG_EXCEPTIONS", top[0][1] >= 20 ? "medium" : "low", [`${exc.length} exception line(s): ${top.map(([k, n]) => `${k} x${n}`).join(", ")}`, clip(first[0])], "read the stack under the first exception in game-own-log.txt", top[0][1] >= 20));
  }
  const perm = own.match(/^.*(requestPermissions|Permission (?:denied|request)|android\.permission\.[A-Z_]+|EYE_TRACKING|READ_EXTERNAL|MANAGE_EXTERNAL)[^\n]*$/m);
  if (perm) out.push(mk("OWN_LOG_PERMISSION", "medium", [clip(perm[0])], "the game asked for a permission: its window can take the focus (see ANR_INPUT_TIMEOUT); the permission may have to be granted beforehand", false));
  const fatal = own.match(/^.*(Fatal error:|LogWindows: Error:|Assertion failed|Ensure condition failed|Unhandled Exception: SIG\w+|LogOutputDevice: Error:|LogLinux: Error|Out of memory|OutOfMemory)[^\n]*$/m);
  if (fatal) out.push(mk("OWN_LOG_FATAL", "high", [clip(fatal[0])], "the engine's own fatal error: the system log usually lacks it", true, ["NATIVE_CRASH"]));
  return out;
}

/** Deep link: findings that describe one event are tied together, so the console can show one chain instead of a list. */
export function linkFindings(findings) {
  const byCode = Object.fromEntries(findings.map((f) => [f.code, f]));
  for (const f of findings) {
    f.relates = [...new Set([...(f.relates || [])].filter((c) => byCode[c]))];
    for (const c of f.relates) if (!byCode[c].relates) byCode[c].relates = [];
    for (const c of f.relates) if (!byCode[c].relates.includes(f.code)) byCode[c].relates.push(f.code);
  }
  // A located crash replaces the generic one: same event, more precision.
  const drop = new Set(byCode.NATIVE_CRASH_LOCATED ? ["NATIVE_CRASH"] : []);
  if (byCode.AUTH_REFUSED) drop.add("RUNS_BUT_ONLINE_AUTH_FAILS");
  const kept = findings.filter((f) => !drop.has(f.code));
  if (byCode.AUTH_REFUSED && byCode.RUNS_BUT_ONLINE_AUTH_FAILS) byCode.AUTH_REFUSED.evidence.push(...byCode.RUNS_BUT_ONLINE_AUTH_FAILS.evidence.filter((e) => !byCode.AUTH_REFUSED.evidence.includes(e)).slice(0, 2));
  return kept;
}
