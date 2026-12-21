export type LoginBodyParseResult =
  | { ok: true; body: unknown }
  | { ok: false; status: 400 };

export async function parseLoginBody(
  request: Pick<Request, "json">,
): Promise<LoginBodyParseResult> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, status: 400 };
  }
}
