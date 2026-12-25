import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { clearRateLimit, incrementRateLimit, readRateLimit } from "./db.js";

const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const SESSION_SECONDS = 8 * 60 * 60;

function getClientIp(request) {
  return request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

function ipDigest(request) {
  return createHash("sha256").update(getClientIp(request)).digest("hex");
}

export async function rateLimit(request, namespace, limit, windowSeconds) {
  const key = `rate:${namespace}:${ipDigest(request)}`;
  const result = await incrementRateLimit(key, windowSeconds);
  return {
    allowed: result.count <= limit,
    remaining: Math.max(0, limit - result.count),
    retryAfter: result.retryAfter,
  };
}

function loginKey(request) {
  return `admin:login:failed:${ipDigest(request)}`;
}

export async function getLoginAttempts(request) {
  const state = await readRateLimit(loginKey(request));
  return { ...state, locked: state.count >= LOGIN_LIMIT };
}

export async function recordFailedLogin(request) {
  const state = await incrementRateLimit(loginKey(request), LOGIN_WINDOW_SECONDS);
  return {
    ...state,
    attemptsRemaining: Math.max(0, LOGIN_LIMIT - state.count),
    locked: state.count >= LOGIN_LIMIT,
  };
}

export async function clearFailedLogins(request) {
  await clearRateLimit(loginKey(request));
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
  if (!origin) return false;

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  // Render terminates HTTPS at its proxy, so the Node process may see an
  // internal HTTP URL. Compare Origin with the public host/protocol forwarded
  // by the trusted platform proxy instead of request.url's internal origin.
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0].trim();
  const host = forwardedHost || request.headers.get("host");
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const protocol = forwardedProto || new URL(request.url).protocol.replace(":", "");

  if (!host || !["http", "https"].includes(protocol)) return false;
  return parsedOrigin.origin === `${protocol}://${host}`;
}

export const LOGIN_LIMIT_ATTEMPTS = LOGIN_LIMIT;
export const LOGIN_WINDOW = LOGIN_WINDOW_SECONDS;
