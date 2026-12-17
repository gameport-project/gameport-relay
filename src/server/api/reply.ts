// An answer of the relay over HTTP.

export function reply(status: number, body?: any, headers = {}) {
  const json = body !== undefined && typeof body === "object";
  return new Response(json ? JSON.stringify(body) : null, { status, headers: json ? { "content-type": "application/json", ...headers } : headers });
}
