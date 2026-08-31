import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { tap, catchError } from 'rxjs/operators';
import { Observable, throwError } from 'rxjs';

@Injectable()
export class HttpRequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();

    const { method, url } = req;
    const requestId = req.requestId || 'no-id';
    const start = Date.now();

    this.logger.log(`--> [${requestId}] ${method} ${url}`);

    return next.handle().pipe(
      tap(() => {
        const ms = Date.now() - start;
        this.logger.log(
          `<-- [${requestId}] ${method} ${url} ${res.statusCode} +${ms}ms`,
        );
      }),

      catchError((err) => {
        const ms = Date.now() - start;  
        const status = err.status || 500;

        if (status >= 500) {
          this.logger.error(
            `<-- [${requestId}] ${method} ${url} ${status} +${ms}ms - ${err.message}`,
            err.stack,
          );
        } else {
          this.logger.warn(
            `<-- [${requestId}] ${method} ${url} ${status} +${ms}ms - ${err.message}`,
          );
        }

        return throwError(() => err);
      }),
    );
  }
}
