import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ERROR_CODES, type ApiErrorBody, type ErrorCode } from '@es2/contracts';
import { DomainError } from './domain-error';

@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<FastifyRequest>();
    const reply = ctx.getResponse<FastifyReply>();
    const requestId = typeof request.id === 'string' ? request.id : 'unknown';

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred.';
    let details: Record<string, unknown> | undefined;

    if (exception instanceof DomainError) {
      code = exception.code;
      status = ERROR_CODES[exception.code];
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = status === HttpStatus.NOT_FOUND ? 'NOT_FOUND' : 'VALIDATION_FAILED';
      message = exception.message;
    }

    const body: ApiErrorBody = {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        requestId,
      },
    };

    void reply.status(status).send(body);
  }
}
