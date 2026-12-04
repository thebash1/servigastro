import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import type { OrderStatus } from "@servigastro/shared";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { OptionalSessionGuard } from "../../common/guards/optional-session.guard";
import { SessionAuthGuard } from "../../common/guards/session-auth.guard";
import type { SessionPayload } from "../../core/security/auth-crypto.service";
import { OrdersService } from "./orders.service";

@Controller("orders")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @UseGuards(OptionalSessionGuard)
  list(
    @CurrentUser() session: SessionPayload | null,
    @Query("view") view?: string
  ) {
    return this.ordersService.listOrders(session, view || "all");
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(SessionAuthGuard)
  create(@CurrentUser() session: SessionPayload, @Body() body: unknown) {
    return this.ordersService.createOrder(session, body);
  }

  @Patch(":id")
  @UseGuards(SessionAuthGuard)
  transition(
    @CurrentUser() session: SessionPayload,
    @Param("id") id: string,
    @Body() body: { status?: OrderStatus }
  ) {
    return this.ordersService.transitionOrder(session, id, body?.status);
  }
}
