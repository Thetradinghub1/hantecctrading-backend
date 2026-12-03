import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Authed } from '../interfaces/actor.interface';
@Injectable()
export class AdminGuard implements CanActivate {
    canActivate(c: ExecutionContext) {
        if (c.switchToHttp().getRequest<Authed>().actor?.role !== 'admin')
            throw new ForbiddenException('Administrator required');
        return true;
    }
}
