// What Cloudflare runs. It exports the handler alone: the runtime reads any other export of the entry as a handler of its own.
export { default } from "./worker.ts";
