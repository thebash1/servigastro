import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { OptionalSessionGuard } from "../../common/guards/optional-session.guard";
import { EnvConfigService } from "../../core/config/env.service";
import {
  SESSION_COOKIE_NAME,
  type SessionPayload,
} from "../../core/security/auth-crypto.service";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly env: EnvConfigService
  ) {}

  private setSessionCookie(res: Response, token: string): void {
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.env.isProduction,
      path: "/",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });
  }

  @Get("me")
  @UseGuards(OptionalSessionGuard)
  me(@CurrentUser() session: SessionPayload | null) {
    return this.authService.getMe(session);
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const result = this.authService.login(body);
    this.setSessionCookie(res, result.token);
    return { user: result.user, tenant: result.tenant };
  }

  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  register(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const result = this.authService.register(body);
    this.setSessionCookie(res, result.token);
    return { user: result.user, tenant: result.tenant };
  }

  @Post("logout")
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    return { ok: true };
  }
}
