import assert from "node:assert/strict";
import test from "node:test";

import { parseLoginBody } from "./login-request";

test("classifies syntactically invalid login JSON as Bad Request", async () => {
  const result = await parseLoginBody(
    new Request("http://localhost/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{invalid",
    }),
  );

  assert.deepEqual(result, { ok: false, status: 400 });
});
