const originalFetch = globalThis.fetch;

if (process.env.MORPHFOLIO_E2E_OAUTH_MOCK !== "true") {
  throw new Error("The GitHub OAuth mock may only be loaded by the dedicated E2E OAuth server.");
}

const tokenEndpoint = "https://github.com/login/oauth/access_token";
const userEndpoint = "https://api.github.com/user";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

  if (url === tokenEndpoint) {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    if (body.client_id !== "morphfolio-e2e-client" ||
        body.client_secret !== "morphfolio-e2e-secret" ||
        body.redirect_uri !== "http://localhost:3101/api/auth/github/callback") {
      return json({ error: "invalid_client" }, 401);
    }
    if (body.code === "token-failure") return json({ error: "bad_verification_code" }, 401);
    if (body.code === "valid-code") return json({ access_token: "e2e-valid-access-token", token_type: "bearer" });
    if (body.code === "wrong-owner") return json({ access_token: "e2e-wrong-owner-access-token", token_type: "bearer" });
    return json({ error: "bad_verification_code" }, 401);
  }

  if (url === userEndpoint) {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const token = headers.get("authorization");
    if (token === "Bearer e2e-valid-access-token") {
      return json({ id: 900000002, login: "e2e-first-login", avatar_url: "https://avatars.githubusercontent.com/u/900000002" });
    }
    if (token === "Bearer e2e-wrong-owner-access-token") {
      return json({ id: 900000099, login: "not-the-owner", avatar_url: "https://avatars.githubusercontent.com/u/900000099" });
    }
    return json({ message: "Bad credentials" }, 401);
  }

  return originalFetch(input, init);
};