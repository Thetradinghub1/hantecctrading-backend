import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { InvestmentPlansController } from './controllers/investment-plans.controller';
import { InvestmentPlansService } from './services/investment-plans.service';
@Module({ imports: [DatabaseModule, CatalogModule, AuthModule], controllers: [InvestmentPlansController], providers: [InvestmentPlansService], exports: [InvestmentPlansService] })
export class InvestmentPlansModule {
}
