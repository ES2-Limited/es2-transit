import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ERROR_CODES, type ApiErrorBody, type ErrorCode } from '@es2/contracts';
import { DomainError } from './domain-error';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

function codeFor(status: number): ErrorCode {
  return CODE_BY_STATUS[status] ?? (status < 500 ? 'VALIDATION_FAILED' : 'INTERNAL_ERROR');
}

/** Status of a client error raised by Nest or Fastify (e.g. malformed JSON), if it is one. */
function httpStatusOf(exception: unknown): number | undefined {
  if (exception instanceof HttpException) return exception.getStatus();
  if (exception instanceof Error && 'statusCode' in exception) {
    const { statusCode } = exception;
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) return statusCode;
  }
  return undefined;
}

@Catch()
export class DomainErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const requestId = ctx.getRequest<FastifyRequest>().id;

    let status: number = ERROR_CODES.INTERNAL_ERROR;
    let error: Omit<ApiErrorBody['error'], 'requestId'> = {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    };

    const httpStatus = httpStatusOf(exception);
    if (exception instanceof DomainError) {
      status = ERROR_CODES[exception.code];
      error = { code: exception.code, message: exception.message, details: exception.details };
    } else if (exception instanceof Error && httpStatus !== undefined) {
      status = httpStatus;
      error = { code: codeFor(httpStatus), message: exception.message };
    } else {
      this.logUnexpected(exception, requestId);
    }

    const body: ApiErrorBody = { error: { ...error, requestId } };
    void ctx.getResponse<FastifyReply>().status(status).send(body);
  }

  /** Leaves out the message: database errors can quote passenger data (Guardrail D3). */
  private logUnexpected(exception: unknown, requestId: string): void {
    const isError = exception instanceof Error;
    this.logger.error({
      msg: 'Unhandled exception',
      requestId,
      errorName: isError ? exception.name : typeof exception,
      errorCode: isError && 'code' in exception ? String(exception.code) : undefined,
      frames: isError ? exception.stack?.split('\n').filter((l) => /^\s+at /.test(l)) : undefined,
    });
  }
}
