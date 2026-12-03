import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AuditModule } from '../audit/audit.module';
import { DepositAddressEventsService } from './services/deposit-address-events.service';
import { DepositAddressesService } from './services/deposit-addresses.service';
@Module({ imports: [DatabaseModule, RedisModule, AuditModule], controllers: [], providers: [DepositAddressesService, DepositAddressEventsService], exports: [DepositAddressesService, DepositAddressEventsService] })
export class DepositAddressesModule {
}
