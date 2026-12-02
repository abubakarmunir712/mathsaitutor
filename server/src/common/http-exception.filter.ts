import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

const CODES: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  402: 'insufficient_credits',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  413: 'payload_too_large',
  429: 'rate_limited',
};

/** Every error leaves the API as `{ statusCode, message, code }`. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const body = exception.getResponse();
      let message = exception.message;
      let code = CODES[statusCode] ?? 'error';
      if (typeof body === 'object' && body) {
        const b = body as { message?: string | string[]; code?: string };
        if (b.message) message = Array.isArray(b.message) ? b.message.join(', ') : b.message;
        if (b.code) code = b.code;
      }
      if (statusCode === 429) message = 'Too many requests. Please wait a moment and try again.';
      if (statusCode === 413) message = 'That photo is too big. Please take a smaller picture and try again.';
      res.status(statusCode).json({ statusCode, message, code });
      return;
    }
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    res.status(500).json({ statusCode: 500, message: 'Something went wrong. Please try again.', code: 'internal_error' });
  }
}
