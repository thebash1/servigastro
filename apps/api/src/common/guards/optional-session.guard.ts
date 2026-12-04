import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import {
  AuthCryptoService,
  SESSION_COOKIE_NAME,
} from "../../core/security/auth-crypto.service";
import type { AuthenticatedRequest } from "../decorators/current-user.decorator";

@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(private readonly authCrypto: AuthCryptoService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    req.sessionUser = this.authCrypto.verifySessionToken(token);
    return true;
  }
}
