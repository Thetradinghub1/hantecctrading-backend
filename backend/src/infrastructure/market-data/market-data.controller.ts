import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MarketDataService } from './market-data.service';

@ApiTags('market')
@Controller('market')
export class MarketDataController {
    constructor(private readonly marketData: MarketDataService) { }

    @Get('price')
    price() {
        return this.marketData.marketPrices();
    }
}
