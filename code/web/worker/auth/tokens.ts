import { SignJWT, jwtVerify, importPKCS8, exportJWK, importJWK, type JWK } from "jose";

const ALG = "ES256";
const KID = "1";

export interface AuthClaims {
  sub: string;
  preferredUsername: string;
  picture: string | null;
  email?: string;
}

interface RelayState {
  redirectUri: string;
  accessState: string;
}

interface Keys {
  privateKey: CryptoKey;
  publicJwk: JWK;
  verifyKey: CryptoKey;
}

/** Module-level memoized key derivation — one PKCS8 import + JWK export per isolate, not per request. */
let cachedKeys: Promise<Keys> | null = null;

async function getKeys(env: Env): Promise<Keys> {
  if (!cachedKeys) {
    cachedKeys = (async () => {
      const pem = env.OIDC_SIGNING_KEY;
      // extractable: true — exportJWK() below needs to pull the public components back out.
      const privateKey = await importPKCS8(pem, ALG, { extractable: true });
      const fullJwk = await exportJWK(privateKey);
      // Explicit allowlist, not spread-and-delete: an EC JWK exported from a private
      // CryptoKey carries d, and that must never reach getJwks()'s output.
      const publicJwk: JWK = {
        kty: fullJwk.kty,
        crv: fullJwk.crv,
        x: fullJwk.x,
        y: fullJwk.y,
        alg: ALG,
        use: "sig",
        kid: KID,
      };
      const verifyKey = await importJWK(publicJwk, ALG);
      return { privateKey: privateKey as CryptoKey, publicJwk, verifyKey: verifyKey as CryptoKey };
    })();
  }
  return cachedKeys;
}

export async function getJwks(env: Env): Promise<{ keys: JWK[] }> {
  const { publicJwk } = await getKeys(env);
  return { keys: [publicJwk] };
}

export async function signRelayState(env: Env, relay: RelayState): Promise<string> {
  const { privateKey } = await getKeys(env);
  return new SignJWT({ ru: relay.redirectUri, rs: relay.accessState })
    .setProtectedHeader({ alg: ALG, kid: KID })
    .setIssuedAt()
    .setAudience("relay")
    .setExpirationTime("10m")
    .sign(privateKey);
}

export async function verifyRelayState(env: Env, token: string): Promise<RelayState> {
  const { verifyKey } = await getKeys(env);
  const { payload } = await jwtVerify(token, verifyKey, { audience: "relay" });
  return { redirectUri: payload.ru as string, accessState: payload.rs as string };
}

function claimsToPayload(claims: AuthClaims): Record<string, unknown> {
  return {
    sub: claims.sub,
    discord_id: claims.sub, // Access overwrites `sub`; this is what reaches the origin
    preferred_username: claims.preferredUsername,
    picture: claims.picture,
    ...(claims.email !== undefined ? { email: claims.email } : {}),
  };
}

function payloadToClaims(payload: Record<string, unknown>): AuthClaims {
  return {
    sub: payload.sub as string,
    preferredUsername: payload.preferred_username as string,
    picture: (payload.picture as string | null) ?? null,
    ...(payload.email !== undefined ? { email: payload.email as string } : {}),
  };
}

export async function signAuthCode(env: Env, claims: AuthClaims): Promise<string> {
  const { privateKey } = await getKeys(env);
  return new SignJWT(claimsToPayload(claims))
    .setProtectedHeader({ alg: ALG, kid: KID })
    .setIssuedAt()
    .setAudience("auth-code")
    .setExpirationTime("60s")
    .sign(privateKey);
}

export async function verifyAuthCode(env: Env, token: string): Promise<AuthClaims> {
  const { verifyKey } = await getKeys(env);
  const { payload } = await jwtVerify(token, verifyKey, { audience: "auth-code" });
  return payloadToClaims(payload);
}

export async function signIdToken(env: Env, claims: AuthClaims): Promise<string> {
  const { privateKey } = await getKeys(env);
  return new SignJWT(claimsToPayload(claims))
    .setProtectedHeader({ alg: ALG, kid: KID })
    .setIssuedAt()
    .setIssuer(oidcIssuer(env))
    .setAudience(env.ACCESS_CLIENT_ID)
    .setExpirationTime("5m")
    .sign(privateKey);
}

export async function verifyIdToken(env: Env, token: string): Promise<AuthClaims> {
  const { verifyKey } = await getKeys(env);
  const { payload } = await jwtVerify(token, verifyKey, { audience: env.ACCESS_CLIENT_ID });
  return payloadToClaims(payload);
}

/** `PUBLIC_ORIGIN` carries no trailing slash. */
export const oidcIssuer = (env: Pick<Env, "PUBLIC_ORIGIN">): string => `${env.PUBLIC_ORIGIN}/auth`;
