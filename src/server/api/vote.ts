import { keepDeclaredName } from "../services/device_names.ts";
// A player's answer arrives.
import { notifyVote } from "../services/notify.ts";
import { MAX_BODY_BYTES, validate, voterHash } from "./input.ts";
import { alignDevice, previousAnswer, recordVote, saveContact, saveContext, saveFeatures, saveLaunch, saveRunFigures, thisHour, upsert } from "../db/answers-write.ts";
import { saveSteamOnline } from "../db/steam-online.ts";
import { saveVoteEngine } from "../db/engines.ts";
import { reply } from "./reply.ts";
import { answerRequests } from "../db/requests.ts";

export async function vote(request, env, table, ctx) {
  // One player cannot flood the database: the limit is per address, and the address is used for nothing else.
  if (env.LIMITER) {
    const { success } = await env.LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
    if (!success) return reply(429, { error: "too many votes" });
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return reply(413, { error: "too large" });
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return reply(400, { error: "not json" });
  }
  const { vote: checked, error } = validate(message);
  if (error) return reply(400, { error });
  const voter = await voterHash(checked.voter, env.VOTER_SALT);
  const today = new Date().toISOString().slice(0, 10);
  const values = [checked.appId, voter, checked.verdict, checked.app, checked.game ?? null, checked.device, checked.offline ? 1 : 0, today, thisHour()];
  const issues = checked.issues.length ? checked.issues.join(",") : null;
  const attempts: [number, any[]][] = [
    [3, [...values, issues, checked.model ?? null, checked.codename ?? null, checked.report ?? null]],
    [2, [...values, issues, checked.model ?? null, checked.codename ?? null]],
    // A database that has not had the migration of the model yet, or that of the issues: the vote is saved without what it cannot hold, which is better than no vote.
    [1, [...values, issues]],
    [0, values],
  ];
  let saved = await recordVote(env, table, values, issues, checked);
  for (const [level, args] of saved ? [] : attempts) {
    try {
      await env.DB.prepare(upsert(table, level)).bind(...(args as any[])).run();
      saved = true;
      break;
    } catch {
      // The next try holds less.
    }
  }
  // What the database said stays here: the player only learns that it did not work.
  if (!saved) return reply(500, { error: "not saved" });
  // The developer's message to this player for this game, if there is one, is answered by this vote.
  if (table === "votes" || table === "votes_test") await answerRequests(env, table, voter, checked.appId);
  if (checked.discord !== undefined) await saveContact(env, table, voter, checked.discord);
  await saveRunFigures(env, table, voter, checked);
  await saveFeatures(env, table, voter, checked);
  await saveSteamOnline(env, table, voter, checked);
  await saveVoteEngine(env, table, voter, checked);
  await saveLaunch(env, table, voter, checked);
  await saveContext(env, table, voter, checked);
  if (checked.model) await alignDevice(env, table, voter, checked.device, checked.model, checked.codename);
  if (table === "votes" && checked.product) await keepDeclaredName(env, checked.model, checked.product);
  // Each set tells its own channel: the real votes the real one, the test set the one for tries.
  if (table === "votes" || table === "votes_test") {
    const before = await previousAnswer(env, table, checked.appId, voter, checked.verdict);
    notifyVote(env, ctx, new URL(request.url).origin, checked, table === "votes" ? "prod" : "test", voter, before);
  }
  return reply(204);
}
