import { HttpException, HttpStatus } from '@nestjs/common';

/** Error with a stable machine-readable `code` for the client. */
export class AppError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string) {
    super({ statusCode: status, code, message }, status);
  }
}

export const notFound = (what = 'Resource') => new AppError(HttpStatus.NOT_FOUND, 'not_found', `${what} not found`);
export const badRequest = (message: string, code = 'bad_request') => new AppError(HttpStatus.BAD_REQUEST, code, message);
