const deployUrl = process.env.DEPLOY_URL;

function getDeploymentOrigin(): URL {
  if (!deployUrl) {
    throw new Error("DEPLOY_URL is required, for example https://khuji.example.com.");
  }

  let parsed: URL;
  try {
    parsed = new URL(deployUrl);
  } catch {
    throw new Error("DEPLOY_URL must be a valid absolute URL.");
  }

  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    (parsed.pathname !== "/" && parsed.pathname !== "")
  ) {
    throw new Error("DEPLOY_URL must be an HTTP(S) origin without credentials, path, query, or fragment.");
  }

  return parsed;
}

async function request(path: string): Promise<Response> {
  const response = await fetch(new URL(path, getDeploymentOrigin()), {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  console.info(
    `GET ${path} -> ${response.status} | x-vercel-cache=${response.headers.get("x-vercel-cache") ?? "n/a"} | cf-cache-status=${response.headers.get("cf-cache-status") ?? "n/a"}`
  );
  return response;
}

function assertStatus200(response: Response, path: string): void {
  if (response.status !== 200) {
    throw new Error(`${path} returned ${response.status}; expected 200.`);
  }
}

function assertSecurityHeaders(response: Response, path: string): void {
  const requiredHeaders: Array<[string, string]> = [
    ["x-frame-options", "DENY"],
    ["x-content-type-options", "nosniff"],
  ];

  for (const [name, expected] of requiredHeaders) {
    const actual = response.headers.get(name);
    if (actual?.toLowerCase() !== expected.toLowerCase()) {
      throw new Error(`${path} must include ${name}: ${expected}.`);
    }
  }
}

async function verifyProduction(): Promise<void> {
  const fastHealth = await request("/api/health");
  assertStatus200(fastHealth, "/api/health");
  const fastHealthBody = (await fastHealth.json()) as { mode?: string };
  if (fastHealthBody.mode !== "edge-fast") {
    throw new Error("/api/health did not report edge-fast mode.");
  }

  const deepHealth = await request("/api/health?deep=1");
  assertStatus200(deepHealth, "/api/health?deep=1");
  const deepHealthBody = (await deepHealth.json()) as { dbLatencyMs?: unknown };
  if (
    typeof deepHealthBody.dbLatencyMs !== "number" ||
    !Number.isFinite(deepHealthBody.dbLatencyMs) ||
    deepHealthBody.dbLatencyMs < 0
  ) {
    throw new Error("/api/health?deep=1 must return a non-negative dbLatencyMs.");
  }

  for (const path of ["/", "/dhaka/dhanmondi/cafes"]) {
    const response = await request(path);
    assertStatus200(response, path);
    assertSecurityHeaders(response, path);
    await response.body?.cancel();
  }

  const searchPrime = await request("/api/search?q=kacchi+dmd");
  assertStatus200(searchPrime, "/api/search?q=kacchi+dmd (prime)");
  await searchPrime.body?.cancel();

  const searchVerify = await request("/api/search?q=kacchi+dmd");
  assertStatus200(searchVerify, "/api/search?q=kacchi+dmd (verify)");
  const cachePolicies = [
    searchVerify.headers.get("cache-control"),
    searchVerify.headers.get("cdn-cache-control"),
    searchVerify.headers.get("vercel-cdn-cache-control"),
  ];
  const advertisesSharedCache = cachePolicies.some((value) =>
    /s-maxage\s*=\s*60(?:\D|$)/i.test(value ?? "")
  );
  const secondHitStatus = [
    searchVerify.headers.get("x-vercel-cache"),
    searchVerify.headers.get("cf-cache-status"),
  ];
  const servedFromCache = secondHitStatus.some((value) => /^(?:HIT|STALE)$/i.test(value ?? ""));
  if (!advertisesSharedCache && !servedFromCache) {
    throw new Error(
      "/api/search must advertise s-maxage=60 or the second request must return a CDN cache HIT/STALE."
    );
  }
  await searchVerify.body?.cancel();

  console.info("Production smoke verification passed.");
}

verifyProduction().catch((error: unknown) => {
  console.error("Production smoke verification failed:", error);
  process.exitCode = 1;
});
