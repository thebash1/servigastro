import {
  Body,
  Controller,
  Get,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import type { SessionPayload } from "../../core/security/auth-crypto.service";
import { CashierService } from "./cashier.service";

@Controller("cashier")
@UseGuards(RolesGuard)
@Roles("cashier", "admin", "super_admin")
export class CashierController {
  constructor(private readonly cashierService: CashierService) {}

  @Get()
  dashboard(@CurrentUser() session: SessionPayload) {
    return this.cashierService.getDashboard(session);
  }

  @Post()
  async action(
    @CurrentUser() session: SessionPayload,
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response
  ) {
    const result = await this.cashierService.handleAction(session, body);
    res.status(result.statusCode);
    return result.data;
  }
}
