import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Response } from "express";

/**
 * Normalizes NestJS HTTP error payloads into `{ error: string, statusCode: number }`
 * matching ServiGastro's decoupled API contract.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      let errorMessage = exception.message;

      if (typeof body === "string") {
        errorMessage = body;
      } else if (typeof body === "object" && body !== null) {
        const record = body as Record<string, unknown>;
        if (typeof record.error === "string" && record.message === undefined) {
          errorMessage = record.error;
        } else if (Array.isArray(record.message) && record.message.length > 0) {
          errorMessage = String(record.message[0]);
        } else if (typeof record.message === "string") {
          errorMessage = record.message;
        }
      }

      res.status(status).json({ error: errorMessage, statusCode: status });
      return;
    }

    console.error("[ServiGastro API] Unhandled error:", exception);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: "Error interno del servidor",
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    });
  }
}
