import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { WalletsService } from '../services/wallets.service';
@ApiTags('wallets')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class WalletsController {
    constructor(private readonly service: WalletsService) { }
    @Get('wallets')
    wallets(
        @Req() r: Authed
    ) {
        return this.service.walletList(r.actor);
    }
    @Get('balance')
    balance(
        @Req() r: Authed
    ) {
        return this.service.availableBalance(r.actor);
    }
}