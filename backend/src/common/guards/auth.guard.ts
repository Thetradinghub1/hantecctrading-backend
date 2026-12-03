import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { CacheService } from '../../infrastructure/redis/cache.service';
import { AuthService } from '../../modules/auth/services/auth.service';
import type { Authed } from '../interfaces/actor.interface';
@Injectable()
export class AuthGuard implements CanActivate {
    constructor(private auth: AuthService, private cache: CacheService) { }
    async canActivate(c: ExecutionContext) {
        const req = c.switchToHttp().getRequest<Authed>();
        req.actor = await this.auth.authenticate(req);
        if (!["GET", "HEAD", "OPTIONS"].includes(req.method))
            await this.cache.rate("write:" + req.actor.id, 60, 60);
        return true;
    }
}
