import { describe, expect, it } from "vitest";
import { POST as login } from "../api/auth/login.js";
import { POST as logout } from "../api/auth/logout.js";
import { POST as register } from "../api/auth/register.js";
import { POST as forgot } from "../api/auth/forgot-password.js";
import { POST as reset } from "../api/auth/reset-password.js";
import { POST as inviteValidate } from "../api/invite.js";
import { POST as avatarSet, DELETE as avatarClear } from "../api/auth/avatar.js";

function post(url, body, headers = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("auth mutating routes require same-origin", () => {
  const handlers = [
    ["login", login, { email: "a@b.com", password: "password1" }],
    ["logout", logout, {}],
    ["register", register, { inviteToken: "abcdef0123456789", password: "password1" }],
    ["forgot", forgot, { email: "a@b.com" }],
    ["reset", reset, { token: "abcdef0123456789" }],
    ["invite", inviteValidate, { token: "abcdef0123456789" }],
    ["avatar", avatarSet, { avatarData: "data:image/jpeg;base64,abc" }],
  ];

  for (const [name, handler, body] of handlers) {
    it(`${name} rejects cross-site / missing origin`, async () => {
      const res = await handler(
        post(`https://old-address.example.test/api/${name}`, body, {
          origin: "https://evil.example",
        })
      );
      expect(res.status).toBe(403);
    });
  }

  it("avatar DELETE rejects cross-site / missing origin", async () => {
    const res = await avatarClear(
      new Request("https://old-address.example.test/api/auth/avatar", {
        method: "DELETE",
        headers: { origin: "https://evil.example" },
      })
    );
    expect(res.status).toBe(403);
  });
});
