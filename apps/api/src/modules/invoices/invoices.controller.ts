import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { SessionAuthGuard } from "../../common/guards/session-auth.guard";
import type { SessionPayload } from "../../core/security/auth-crypto.service";
import { InvoicesService } from "./invoices.service";

@Controller("invoices")
@UseGuards(SessionAuthGuard)
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  list(@CurrentUser() session: SessionPayload) {
    return this.invoicesService.listInvoices(session);
  }

  @Get(":id/pdf")
  async downloadPdf(
    @CurrentUser() session: SessionPayload,
    @Param("id") id: string,
    @Res() res: Response
  ) {
    const { filename, buffer } = await this.invoicesService.getInvoicePdf(
      session,
      id
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.status(HttpStatus.OK).send(buffer);
  }

  @Post(":id/email")
  @HttpCode(HttpStatus.OK)
  sendEmail(
    @CurrentUser() session: SessionPayload,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    return this.invoicesService.sendInvoiceByEmail(session, id, body);
  }
}
