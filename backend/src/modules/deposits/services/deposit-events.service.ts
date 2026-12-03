import { Injectable } from '@nestjs/common';
import { CacheService } from '../../../infrastructure/redis/cache.service';
import { publishChange, streamChanges, streamTopics } from '../../../infrastructure/redis/change-events';
import { depositAddressChannel } from '../../deposit-addresses/services/deposit-address-events.service';

const adminChannel = 'trade-lab:deposit-events:admin';
const userChannel = (userId: string) => `trade-lab:deposit-events:user:${userId}`;

@Injectable()
export class DepositEventsService {
    constructor(private readonly cache: CacheService) {}

    publish(userId: string) {
        return publishChange(this.cache, userChannel(userId), adminChannel);
    }

    streamUser(userId: string) {
        return streamTopics(this.cache, {
            [userChannel(userId)]: 'deposit.updated',
            [depositAddressChannel]: 'deposit.address.updated',
        });
    }

    streamAdmin() {
        return streamChanges(this.cache, adminChannel, 'deposit.updated');
    }
}
