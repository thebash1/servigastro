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
  UseGuards,
} from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { OptionalSessionGuard } from "../../common/guards/optional-session.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import type { SessionPayload } from "../../core/security/auth-crypto.service";
import { MenuService } from "./menu.service";

@Controller("menu")
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get()
  @UseGuards(OptionalSessionGuard)
  list(
    @CurrentUser() session: SessionPayload | null,
    @Query("category") category?: string,
    @Query("all") all?: string
  ) {
    return this.menuService.listMenu(
      session,
      category || "all",
      all === "true"
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  create(@CurrentUser() session: SessionPayload, @Body() body: unknown) {
    return this.menuService.createProduct(session, body);
  }

  @Patch()
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  update(
    @CurrentUser() session: SessionPayload,
    @Body() body: Record<string, unknown>
  ) {
    return this.menuService.updateProduct(session, body);
  }

  @Delete()
  @UseGuards(RolesGuard)
  @Roles("admin", "super_admin")
  remove(@CurrentUser() session: SessionPayload, @Query("id") id?: string) {
    return this.menuService.deleteProduct(session, id);
  }
}
