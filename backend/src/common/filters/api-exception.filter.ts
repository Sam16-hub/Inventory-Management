import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message: string | string[] = 'An unexpected error occurred';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
        error = exception.name;
      } else {
        const detail = body as { error?: string; message?: string | string[] };
        error = detail.error ?? exception.name;
        message = detail.message ?? exception.message;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const mappedErrors: Record<string, { statusCode: number; error: string; message: string }> = {
        P2002: { statusCode: HttpStatus.CONFLICT, error: 'Conflict', message: 'A record with that unique value already exists' },
        P2003: { statusCode: HttpStatus.CONFLICT, error: 'Conflict', message: 'This record is still referenced by another record' },
        P2025: { statusCode: HttpStatus.NOT_FOUND, error: 'Not Found', message: 'The requested record was not found' },
        P2034: { statusCode: HttpStatus.CONFLICT, error: 'Conflict', message: 'The record changed during this operation; please retry' },
      };
      const mapped = mappedErrors[exception.code];
      if (mapped) ({ statusCode, error, message } = mapped);
    }

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    return response.status(statusCode).json({
      statusCode,
      error,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}