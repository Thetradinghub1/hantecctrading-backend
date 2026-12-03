import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { validateCreateMarketTicker, validateUpdateMarketTicker } from '../dto/market-ticker.dto';
import { MarketTickersService } from '../services/market-tickers.service';

@ApiTags('market-tickers')
@Controller('market-tickers')
export class MarketTickersController {
    constructor(private readonly service: MarketTickersService) {}

    /** Returns { prices, changes, ticker }, matching the existing market feed contract. */
    @Get()
    getMarketData() {
        return this.service.getMarketData();
    }

    @ApiCookieAuth('lab_access')
    @UseGuards(AuthGuard, AdminGuard)
    @Get('manage')
    getAll() {
        return this.service.getAll();
    }

    @ApiCookieAuth('lab_access')
    @UseGuards(AuthGuard, AdminGuard)
    @Post('manage')
    create(@Req() req: Authed, @Body() body: unknown) {
        let input;
        try {
            input = validateCreateMarketTicker(body);
        } catch (error) {
            throw new BadRequestException(error instanceof Error ? error.message : 'Invalid ticker data');
        }
        return this.service.create(req.actor, input);
    }

    @ApiCookieAuth('lab_access')
    @UseGuards(AuthGuard, AdminGuard)
    @Patch('manage/:id')
    update(@Req() req: Authed, @Param('id') id: string, @Body() body: unknown) {
        let input;
        try {
            input = validateUpdateMarketTicker(body);
        } catch (error) {
            throw new BadRequestException(error instanceof Error ? error.message : 'Invalid ticker data');
        }
        return this.service.update(req.actor, id, input);
    }

    /** Sets a category's price by name (e.g. XAGUSD, "ELITE 1"); the change from the previous price is calculated here. */
    @ApiCookieAuth('lab_access')
    @UseGuards(AuthGuard, AdminGuard)
    @Patch(':category')
    updatePrice(@Req() req: Authed, @Param('category') category: string, @Body() body: unknown) {
        const price = (body as { price?: unknown } | null)?.price;
        if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0)
            throw new BadRequestException('price must be a number greater than zero');
        return this.service.updatePrice(req.actor, category, price);
    }

    @ApiCookieAuth('lab_access')
    @UseGuards(AuthGuard, AdminGuard)
    @Delete('manage/:id')
    delete(@Req() req: Authed, @Param('id') id: string) {
        return this.service.delete(req.actor, id);
    }
}
