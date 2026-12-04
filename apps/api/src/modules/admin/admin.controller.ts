import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { OptionalSessionGuard } from "../../common/guards/optional-session.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import type { SessionPayload } from "../../core/security/auth-crypto.service";
import { AdminService } from "./admin.service";

@Controller("admin")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("analytics")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  analytics(@CurrentUser() session: SessionPayload) {
    return this.adminService.getAnalytics(session);
  }

  @Get("expenses")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  listExpenses(@CurrentUser() session: SessionPayload) {
    return this.adminService.listExpenses(session);
  }

  @Post("expenses")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  createExpense(
    @CurrentUser() session: SessionPayload,
    @Body() body: unknown
  ) {
    return this.adminService.createExpense(session, body);
  }

  @Delete("expenses")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  deleteExpense(
    @CurrentUser() session: SessionPayload,
    @Query("id") id?: string
  ) {
    return this.adminService.deleteExpense(session, id);
  }

  @Get("inventory")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  getInventory(@CurrentUser() session: SessionPayload) {
    return this.adminService.getInventory(session);
  }

  @Post("inventory")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  recordMovement(
    @CurrentUser() session: SessionPayload,
    @Body() body: Record<string, unknown>
  ) {
    return this.adminService.recordInventoryMovement(session, body);
  }

  @Get("users")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  listUsers(@CurrentUser() session: SessionPayload) {
    return this.adminService.listUsers(session);
  }

  @Post("users")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  createUser(@CurrentUser() session: SessionPayload, @Body() body: unknown) {
    return this.adminService.createUser(session, body);
  }

  @Patch("users")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  updateUser(
    @CurrentUser() session: SessionPayload,
    @Body() body: Record<string, unknown>
  ) {
    return this.adminService.updateUser(session, body);
  }

  @Delete("users")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  deleteUser(
    @CurrentUser() session: SessionPayload,
    @Query("id") id?: string
  ) {
    return this.adminService.deleteUser(session, id);
  }

  @Get("license")
  @UseGuards(OptionalSessionGuard)
  getLicense(@CurrentUser() session: SessionPayload | null) {
    return this.adminService.getLicenseAndOrganization(session);
  }

  @Patch("license")
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  updateOrganization(
    @CurrentUser() session: SessionPayload,
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response
  ) {
    const result = this.adminService.handleOrganizationAction(session, body);
    res.status(result.statusCode);
    return result.data;
  }
}
