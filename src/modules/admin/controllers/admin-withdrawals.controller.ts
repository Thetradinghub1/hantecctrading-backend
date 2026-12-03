import { Body, Controller, Get, Param, Post, Query, Req, Sse, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiProduces, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { RejectWithdrawalDto } from '../../withdrawals/dto/reject-withdrawal.dto';
import { WithdrawalEventsService } from '../../withdrawals/services/withdrawal-events.service';
import { WithdrawalsService } from '../../withdrawals/services/withdrawals.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('Admin / withdrawals')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminWithdrawalsController {
    constructor(private readonly service: WithdrawalsService, private readonly events: WithdrawalEventsService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @ApiQuery({ name: 'status', required: false, type: String })
    @Get('withdrawals')
    withdrawals(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, query.status, undefined, true);
    }
    @Sse('withdrawals/events')
    @ApiOperation({ summary: 'Stream withdrawal updates for the admin queue' })
    @ApiProduces('text/event-stream')
    stream() {
        return this.events.streamAdmin();
    }
    @Get('withdrawals/:id')
    withdrawal(
        @Param('id') i: string
    ) {
        return this.service.get(id(i));
    }
    @Post('withdrawals/:id/approve')
    approveWithdrawal(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.reviewWithdrawal(r.actor, id(i), 'approve');
    }
    @Post('withdrawals/:id/reject')
    @ApiDto(RejectWithdrawalDto)
    rejectWithdrawal(
        @Req() r: Authed, 
        @Param('id') i: string, 
        @Body(new DtoValidationPipe(RejectWithdrawalDto)) b: RejectWithdrawalDto
    ) {
        return this.service.reviewWithdrawal(r.actor, id(i), 'reject', b.reason);
    }
}
