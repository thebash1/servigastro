import { Injectable } from "@nestjs/common";
import crypto from "crypto";
import type { PublicUser, User, UserRole } from "@servigastro/shared";
import { EnvConfigService } from "../config/env.service";

export const SESSION_COOKIE_NAME = "servigastro_session";

export interface SessionPayload {
  userId: string;
  tenantId: string;
  branchId: string;
  role: UserRole;
  email: string;
  name: string;
  exp: number;
}

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

@Injectable()
export class AuthCryptoService {
  constructor(private readonly env: EnvConfigService) {}

  hashPassword(password: string): string {
    return hashPasswordSync(password);
  }

  verifyPassword(password: string, storedHash: string): boolean {
    const [salt, key] = storedHash.split(":");
    if (!salt || !key) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(key, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  }

  toPublicUser(user: User): PublicUser {
    const { passwordHash: _, ...rest } = user;
    return rest;
  }

  private signPayload(base64Payload: string): string {
    return crypto
      .createHmac("sha256", this.env.authSecret)
      .update(base64Payload)
      .digest("base64url");
  }

  createSessionToken(user: PublicUser): string {
    const payload: SessionPayload = {
      userId: user.id,
      tenantId: user.tenantId,
      branchId: user.branchId,
      role: user.role,
      email: user.email,
      name: user.name,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
      "base64url"
    );
    const sig = this.signPayload(encoded);
    return `${encoded}.${sig}`;
  }

  verifySessionToken(token: string | undefined): SessionPayload | null {
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expected = this.signPayload(encoded);
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expected);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    try {
      const payload = JSON.parse(
        Buffer.from(encoded, "base64url").toString("utf8")
      ) as SessionPayload;
      if (payload.exp < Date.now()) return null;
      return payload;
    } catch {
      return null;
    }
  }

  hasRequiredRole(role: UserRole, allowed: UserRole[]): boolean {
    if (role === "super_admin") return true;
    return allowed.includes(role);
  }
}
