
import "server-only";

import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import * as OTPAuth from "otpauth";

const SESSION_COOKIE_NAME = "asphalt_admin_session";
const SESSION_DURATION_SECONDS = 12 * 60 * 60;

const SESSION_ISSUER = "asphalt-gauntlet";
const SESSION_AUDIENCE = "asphalt-admin";

function getSessionSecret(): Uint8Array {
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error(
      "ADMIN_SESSION_SECRET must be a 64-character hexadecimal string."
    );
  }

  return new Uint8Array(Buffer.from(secret, "hex"));
}

function getTotp(): OTPAuth.TOTP {
  const secret = process.env.ADMIN_TOTP_SECRET;

  if (!secret) {
    throw new Error("ADMIN_TOTP_SECRET is not configured.");
  }

  return new OTPAuth.TOTP({
    issuer: "Asphalt Gauntlet",
    label: "Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

export function verifyAdminTotp(token: string): boolean {
  if (!/^\d{6}$/.test(token)) {
    return false;
  }

  const totp = getTotp();

  return (
    totp.validate({
      token,
      window: 1,
    }) !== null
  );
}

export async function createAdminSession(): Promise<void> {
  const secret = getSessionSecret();

  const token = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(secret);

  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function verifyAdminSession(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return false;
  }

  try {
    const { payload } = await jwtVerify(token, getSessionSecret(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
    });

    return payload.role === "admin";
  } catch {
    return false;
  }
}

export async function destroyAdminSession(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}
