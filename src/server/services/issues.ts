// What a player can tick as going wrong (the app's Symptom): a fixed list, so what is stored can be counted and nothing else can get in.
export const ISSUES = ["no_image", "flat_window", "closes", "stuck_loading", "no_controls", "controls_nothing", "controls_button", "controls_hands", "no_sound", "no_online", "slow", "no_passthrough", "visual", "other"];
export const ISSUE_SET = new Set(ISSUES);
// What says more about "no_controls": kept only with it, read by the developer alone, so the public totals leave it out.
const CONTROL_DETAILS = new Set(["controls_nothing", "controls_button", "controls_hands"]);
export const PUBLIC_ISSUE_SET = new Set(ISSUES.filter((code) => !CONTROL_DETAILS.has(code)));

/**
 * What an answer says, as the console shows it: "works_controls" for "it works, but not the controls" (an answer "works" that ticked "no_controls" and is not marked as fixed),
 * "works" for any answer marked as fixed, its verdict otherwise. [row] has verdict, issues (codes joined by commas) and fixed.
 */
export function answerKindOf(row) {
  if (row.fixed) return "works";
  if (row.verdict === "works" && String(row.issues ?? "").split(",").includes("no_controls")) return "works_controls";
  return row.verdict;
}

/** The codes an answer keeps, as they came: an answer "works" only those about the controls, and no detail of the controls without "no_controls". */
export function keptIssues(verdict, codes) {
  const said = new Set(codes);
  return ([...said] as string[]).filter((code) => ISSUE_SET.has(code) && (CONTROL_DETAILS.has(code) ? said.has("no_controls") : verdict !== "works" || code === "no_controls"));
}
