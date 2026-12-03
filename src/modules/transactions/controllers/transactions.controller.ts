import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { TransactionsService } from '../services/transactions.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('transactions')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class TransactionsController {
    constructor(private readonly service: TransactionsService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('transactions')
    transactions(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page);
    }
    @Get('transactions/:id')
    transaction(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.get(id(i), { userId: r.actor.id });
    }
}
