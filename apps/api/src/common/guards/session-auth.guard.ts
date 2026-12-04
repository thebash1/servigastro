import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import {
  AuthCryptoService,
  SESSION_COOKIE_NAME,
} from "../../core/security/auth-crypto.service";
import type { AuthenticatedRequest } from "../decorators/current-user.decorator";

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(private readonly authCrypto: AuthCryptoService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const payload = this.authCrypto.verifySessionToken(token);
    if (!payload) {
      throw new UnauthorizedException("No autenticado");
    }
    req.sessionUser = payload;
    return true;
  }
}
