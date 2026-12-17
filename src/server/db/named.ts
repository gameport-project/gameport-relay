// An answer read with the name of its player, written once: the columns of an answer, and where a player's name comes from.
import { CONTACT_TABLES, LABEL_TABLES } from "../console/common.ts";

/** The columns of an answer as the console reads them, from the table or view aliased [alias]. */
export const answerColumns = (alias: string): string => {
  const c = (column: string) => `${alias}.${column}`;
  return [`${c("app_id")} AS appId`, c("voter"), c("verdict"), c("app"), c("game"), c("device"), c("offline"), c("updated"), c("fixed"), `${c("fixed_in")} AS fixedIn`, c("issues"), c("model"), c("codename"), `${c("report_state")} AS reportState`].join(", ");
};

/** How the name of the player of [alias] is read: the one the developer gave, else (with [withContact]) the Discord name the player typed. */
export function playerName(environment: string, alias: string, withContact: boolean): { column: string; joins: string } {
  return {
    column: `${withContact ? "COALESCE(l.label, c.discord)" : "l.label"} AS label`,
    joins: `LEFT JOIN ${LABEL_TABLES[environment]} l ON l.voter = ${alias}.voter ${withContact ? `LEFT JOIN ${CONTACT_TABLES[environment]} c ON c.voter = ${alias}.voter ` : ""}`,
  };
}

/** The lines [read] gives with the Discord names, or without them on a database that has no table for them yet. */
export async function withContacts(read: (withContact: boolean) => Promise<{ results: any[] }>): Promise<any[]> {
  try {
    return (await read(true)).results;
  } catch {
    return (await read(false)).results;
  }
}
