import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/** Rate-limit per logged-in user, falling back to IP for anonymous requests. */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return (req.user?.id as string | undefined) ?? (req.ips?.length ? req.ips[0] : req.ip);
  }
}
