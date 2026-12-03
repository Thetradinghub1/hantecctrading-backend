import { Body, Controller, Delete, Get, Param, Post, Query, Req, Sse, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { DepositAddressesService } from '../../deposit-addresses/services/deposit-addresses.service';
import { CreateDepositDto } from '../dto/create-deposit.dto';
import { SubmitDepositDto } from '../dto/submit-deposit.dto';
import { DepositEventsService } from '../services/deposit-events.service';
import { DepositsService } from '../services/deposits.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('deposits')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class DepositsController {
    constructor(private readonly service: DepositsService, private readonly addresses: DepositAddressesService, private readonly events: DepositEventsService) { }
    @Get('deposits/assets')
    assets() {
        return this.addresses.addresses();
    }
    @Get('deposits/addresses/:asset')
    address(
        @Param('asset') a: string
    ) {
        return this.addresses.address(v.parse(v.asset, a));
    }
    @Post('deposits')
    @ApiDto(CreateDepositDto)
    deposit(
        @Req() r: Authed, 
        @Body(new DtoValidationPipe(CreateDepositDto)) b: CreateDepositDto
    ) {
        return this.service.deposit(r.actor, b);
    }
    @Post('deposits/:id/submit')
    @ApiDto(SubmitDepositDto)
    submit(
        @Req() r: Authed, 
        @Param('id') i: string, 
        @Body(new DtoValidationPipe(SubmitDepositDto)) _b: SubmitDepositDto
    ) {
        return this.service.submit(r.actor, id(i));
    }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @ApiQuery({ name: 'status', required: false, type: String })
    @Get('deposits')
    deposits(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, query.status);
    }
    @Sse('deposits/events')
    @ApiOperation({ summary: 'Stream your deposit updates' })
    @ApiProduces('text/event-stream')
    @ApiOkResponse({ description: 'Stream of ready, deposit.updated, deposit.address.updated, and heartbeat events.', schema: { type: 'string' } })
    stream(@Req() req: Authed) {
        return this.events.streamUser(req.actor.id);
    }
    @Get('deposits/:id')
    depositOne(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.get(id(i), { userId: r.actor.id });
    }

    @Delete('deposits/:id')
    @ApiOperation({
        summary: 'Delete one deposit record',
        description: 'Removes a single deposit record of any status. Balances, ledger transactions and audit history are not changed.',
    })
    deleteDeposit(@Req() r: Authed, @Param('id') i: string) {
        return this.service.deleteDeposit(r.actor, id(i));
    }
}
