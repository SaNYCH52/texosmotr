import { kv } from "@vercel/kv";
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const SESSION_SECONDS = 8 * 60 * 60;

function getClientIp(request) {
  // Vercel sets x-real-ip at the edge. x-forwarded-for is a fallback.
  return request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

function ipDigest(request) {
  return createHash("sha256").update(getClientIp(request)).digest("hex");
}

export async function rateLimit(request, namespace, limit, windowSeconds) {
  const key = `rate:${namespace}:${ipDigest(request)}`;
  const count = Number(await kv.incr(key));
  if (count === 1) await kv.expire(key, windowSeconds);
  const ttl = Math.max(1, Number(await kv.ttl(key)) || windowSeconds);
  return { allowed: count <= limit, remaining: Math.max(0, limit - count), retryAfter: ttl };
}

function loginKey(request) {
  return `admin:login:failed:${ipDigest(request)}`;
}

export async function getLoginAttempts(request) {
  const key = loginKey(request);
  const count = Number(await kv.get(key)) || 0;
  const ttl = Math.max(0, Number(await kv.ttl(key)) || 0);
  return { count, retryAfter: ttl, locked: count >= LOGIN_LIMIT };
}

export async function recordFailedLogin(request) {
  const key = loginKey(request);
  const count = Number(await kv.incr(key));
  if (count === 1) await kv.expire(key, LOGIN_WINDOW_SECONDS);
  const retryAfter = Math.max(1, Number(await kv.ttl(key)) || LOGIN_WINDOW_SECONDS);
  return {
    count,
    attemptsRemaining: Math.max(0, LOGIN_LIMIT - count),
    retryAfter,
    locked: count >= LOGIN_LIMIT,
  };
}

export async function clearFailedLogins(request) {
  await kv.del(loginKey(request));
}

function sessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) return null;
  return secret;
}

export function createAdminSession() {
  const secret = sessionSecret();
  if (!secret) throw new Error("ADMIN_SESSION_SECRET must contain at least 32 characters");
  const payload = `${Date.now() + SESSION_SECONDS * 1000}.${randomBytes(24).toString("hex")}`;
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return { token: `${payload}.${signature}`, maxAge: SESSION_SECONDS };
}

export function verifyAdminSession(token) {
  const secret = sessionSecret();
  if (!secret || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [expiresAt, nonce, signature] = parts;
  if (!/^\d+$/.test(expiresAt) || !/^[a-f0-9]{48}$/.test(nonce)) return false;
  if (Number(expiresAt) <= Date.now()) return false;

  const payload = `${expiresAt}.${nonce}`;
  const expected = createHmac("sha256", secret).update(payload).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function isAdminRequest(request) {
  return verifyAdminSession(request.cookies.get("admin_session")?.value);
}

export function hasValidOrigin(request) {
  const origin = request.headers.get("origin");
  return !!origin && origin === new URL(request.url).origin;
}

export const LOGIN_LIMIT_ATTEMPTS = LOGIN_LIMIT;
export const LOGIN_WINDOW = LOGIN_WINDOW_SECONDS;
