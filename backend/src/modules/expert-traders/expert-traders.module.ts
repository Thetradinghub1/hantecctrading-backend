import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ExpertTradersController } from './controllers/expert-traders.controller';
import { ExpertTradersService } from './services/expert-traders.service';
@Module({ imports: [DatabaseModule, CatalogModule, AuthModule], controllers: [ExpertTradersController], providers: [ExpertTradersService], exports: [ExpertTradersService] })
export class ExpertTradersModule {
}
