import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { DepositsModule } from '../deposits/deposits.module';
import { WalletsModule } from '../wallets/wallets.module';
import { CardsController } from './controllers/cards.controller';
import { CardsService } from './services/cards.service';
@Module({ imports: [DatabaseModule, WalletsModule, DepositsModule, AuthModule], controllers: [CardsController], providers: [CardsService] })
export class CardsModule {
}
