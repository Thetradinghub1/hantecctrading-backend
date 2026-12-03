import { Injectable } from '@nestjs/common';
import { CacheService } from '../../../infrastructure/redis/cache.service';
import { publishChange } from '../../../infrastructure/redis/change-events';

/** One channel for every user: deposit addresses are shared, not per-user. */
export const depositAddressChannel = 'trade-lab:deposit-events:addresses';

@Injectable()
export class DepositAddressEventsService {
    constructor(private readonly cache: CacheService) {}

    publish() {
        return publishChange(this.cache, depositAddressChannel);
    }
}
