import { Body, Controller, Get, Param, Post, Query, Req, Sse, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiProduces, ApiQuery, ApiTags, ApiCreatedResponse, ApiBadRequestResponse, ApiNotFoundResponse, ApiUnsupportedMediaTypeResponse } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CreateWithdrawalDto } from '../dto/create-withdrawal.dto';
import { WithdrawalEventsService } from '../services/withdrawal-events.service';
import { WithdrawalsService } from '../services/withdrawals.service';
const id = (s: string) => v.parse<string>(v.id, s);
const uuid = { type: 'string' as const, format: 'uuid' };
const dateTime = { type: 'string' as const, format: 'date-time' };
const withdrawalStatus = { type: 'string' as const, enum: ['pending', 'approved', 'rejected'] };

const withdrawalSchema = {
    type: 'object' as const,
    required: ['_id', 'userId', 'createdAt', 'asset', 'amount', 'fullName', 'phoneNumber', 'destination', 'network', 'status', 'mode'],
    properties: {
        _id: uuid,
        userId: uuid,
        createdAt: dateTime,
        updatedAt: dateTime,
        asset: { type: 'string' as const, enum: ['BTC', 'ETH', 'USDT'] },
        amount: { type: 'string' as const, example: '20.000000', description: 'Amount in the selected asset.' },
        amountUSD: { type: 'string' as const, example: '20.00', description: 'Original USD amount. Older records can omit this field.' },
        fullName: { type: 'string' as const, example: 'Alex Morgan' },
        phoneNumber: { type: 'string' as const, example: '+12025550142' },
        destination: { type: 'string' as const, example: 'wallet_12345' },
        network: { type: 'string' as const, example: 'TRON (TRC20)' },
        status: withdrawalStatus,
        mode: { type: 'string' as const, enum: ['simulation'] },
        reviewedBy: uuid,
        reviewedAt: dateTime,
        reason: { type: 'string' as const },
    },
};

@ApiTags('withdrawals')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class WithdrawalsController {
    constructor(private readonly service: WithdrawalsService, private readonly events: WithdrawalEventsService) { }
    @Post('withdrawals')
    @ApiDto(CreateWithdrawalDto)
    @ApiOperation({ summary: 'Submit a withdrawal for review', description: 'Reserves the funds and creates a pending withdrawal in one transaction.' })
    @ApiCreatedResponse({ description: 'The pending withdrawal.', schema: withdrawalSchema })
    @ApiBadRequestResponse({ description: 'Invalid withdrawal details or insufficient available funds.' })
    @ApiNotFoundResponse({ description: 'No wallet exists for the selected asset.' })
    @ApiUnsupportedMediaTypeResponse({ description: 'Send withdrawal details as application/json.' })
    withdraw(
        @Req() r: Authed, 
        @Body(new DtoValidationPipe(CreateWithdrawalDto)) b: CreateWithdrawalDto
    ) {
        return this.service.withdrawal(r.actor, b);
    }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @ApiQuery({ name: 'status', required: false, type: String })
    @Get('withdrawals')
    withdrawals(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, query.status);
    }
    @Sse('withdrawals/events')
    @ApiOperation({ summary: 'Authenticated withdrawal update stream (use EventSource, not Swagger Try it out)' })
    @ApiProduces('text/event-stream')
    stream(@Req() r: Authed) {
        return this.events.stream(r.actor.id);
    }
    @Get('withdrawals/:id')
    withdrawOne(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.get(id(i), { userId: r.actor.id });
    }
}
