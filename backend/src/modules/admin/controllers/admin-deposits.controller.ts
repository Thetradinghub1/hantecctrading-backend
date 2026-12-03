import { Body, Controller, Delete, Get, Param, Post, Query, Req, Sse, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { RejectDepositDto } from '../../deposits/dto/reject-deposit.dto';
import { DepositEventsService } from '../../deposits/services/deposit-events.service';
import { DepositsService } from '../../deposits/services/deposits.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('Admin / deposits')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminDepositsController {
    constructor(private readonly service: DepositsService, private readonly events: DepositEventsService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @ApiQuery({ name: 'status', required: false, type: String })
    @Get('deposits')
    deposits(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, query.status, undefined, true);
    }
    @Sse('deposits/events')
    @ApiOperation({ summary: 'Stream deposit updates for the admin queue' })
    @ApiProduces('text/event-stream')
    @ApiOkResponse({ description: 'Stream of ready, deposit.updated, and heartbeat events.', schema: { type: 'string' } })
    stream() {
        return this.events.streamAdmin();
    }
    @Get('deposits/:id')
    deposit(
        @Param('id') i: string
    ) {
        return this.service.get(id(i));
    }
    @Delete('users/:userId/deposits')
    @ApiOperation({
        summary: 'Delete finalized deposits for one user',
        description: 'Removes approved and rejected deposit records. Draft and pending deposits are retained; ledger transactions and audit history are not deleted.',
    })
    @ApiOkResponse({
        description: 'Number of finalized deposit records removed.',
        schema: {
            type: 'object',
            required: ['userId', 'deletedCount'],
            properties: {
                userId: { type: 'string', format: 'uuid' },
                deletedCount: { type: 'integer', minimum: 0 },
            },
        },
    })
    deleteFinalizedDeposits(
        @Req() r: Authed,
        @Param('userId') userId: string,
    ) {
        return this.service.deleteFinalizedForUser(r.actor, id(userId));
    }
    @Delete('deposits/:id')
    @ApiOperation({
        summary: 'Delete one deposit record',
        description: 'Removes a single deposit record of any status. Balances, ledger transactions and audit history are not changed.',
    })
    deleteDeposit(@Req() r: Authed, @Param('id') i: string) {
        return this.service.deleteDeposit(r.actor, id(i));
    }
    @Post('deposits/:id/approve')
    approveDeposit(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.reviewDeposit(r.actor, id(i), 'approve');
    }
    @Post('deposits/:id/reject')
    @ApiDto(RejectDepositDto)
    rejectDeposit(
        @Req() r: Authed, 
        @Param('id') i: string, 
        @Body(new DtoValidationPipe(RejectDepositDto)) b: RejectDepositDto
    ) {
        return this.service.reviewDeposit(r.actor, id(i), 'reject', b.reason);
    }
}
