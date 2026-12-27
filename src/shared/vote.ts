import type { Engine } from "./engine.ts";

/** What the relay knows of an answer, in one place: the server's routes and, later, the console read the same shapes. */
export type Verdict = "works" | "offline_only" | "fails";
export type DeviceKind = "quest" | "pico" | "samsung" | "phone" | "tablet" | "other";

/** How steadily a run went, as the app measures it. */
export interface Performance {
  seconds: number;
  held: number;
  target: number;
}

/** Steam's own online functions an answer can name, when the game was seen using them: lobbies, Steam's network (sockets or messages), and the old way to send packets. */
export const STEAM_ONLINE = ["lobby", "sockets", "p2p"];

/** An answer as it comes from the app, once checked. */
export interface IncomingVote {
  appId: number;
  verdict: Verdict;
  app: string;
  device: DeviceKind;
  voter: string;
  game?: string;
  model?: string;
  codename?: string;
  discord?: string;
  offline?: boolean;
  issues?: string[];
  report?: string;
  perf?: Performance;
  run?: Record<string, any>;
  framePlugin?: boolean;
  steamOnline?: string[];
  engine?: Engine;
  launch?: Record<string, any>;
  context?: Record<string, any>;
  [other: string]: any;
}

/** What the console may change of an answer. */
export interface VoteFields {
  verdict?: Verdict;
  device?: DeviceKind;
  offline?: boolean;
}

/** A text in the two languages a message is written in. */
export interface Texts {
  en: string;
  fr: string;
}

/** A line read from the database. Its columns are those the query asked for. */
export type Row = Record<string, any>;
