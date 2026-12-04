import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import type { SessionPayload } from "../../core/security/auth-crypto.service";

export interface AuthenticatedRequest extends Request {
  sessionUser?: SessionPayload | null;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SessionPayload | null => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return req.sessionUser ?? null;
  }
);
