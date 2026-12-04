import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { UserRole } from "@servigastro/shared";
import {
  AuthCryptoService,
  SESSION_COOKIE_NAME,
} from "../../core/security/auth-crypto.service";
import { ROLES_KEY } from "../decorators/roles.decorator";
import type { AuthenticatedRequest } from "../decorators/current-user.decorator";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authCrypto: AuthCryptoService
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()]
    );

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const payload = req.sessionUser ?? this.authCrypto.verifySessionToken(token);

    if (!payload) {
      throw new UnauthorizedException("No autenticado");
    }

    req.sessionUser = payload;

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    if (!this.authCrypto.hasRequiredRole(payload.role, requiredRoles)) {
      throw new ForbiddenException("No autorizado para esta operación");
    }

    return true;
  }
}
