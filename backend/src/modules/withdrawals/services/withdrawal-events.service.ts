import { Injectable } from '@nestjs/common';
import { CacheService } from '../../../infrastructure/redis/cache.service';
import { publishChange, streamChanges } from '../../../infrastructure/redis/change-events';

const adminChannel = 'trade-lab:withdrawal-events:admin';
const channel = (userId: string) => `trade-lab:withdrawal-events:${userId}`;

@Injectable()
export class WithdrawalEventsService {
    constructor(private readonly cache: CacheService) {}

    publish(userId: string) {
        // Tell the user's own screens and every open admin screen.
        return publishChange(this.cache, channel(userId), adminChannel);
    }

    stream(userId: string) {
        return streamChanges(this.cache, channel(userId), 'withdrawal.updated');
    }

    streamAdmin() {
        return streamChanges(this.cache, adminChannel, 'withdrawal.updated');
    }
}
