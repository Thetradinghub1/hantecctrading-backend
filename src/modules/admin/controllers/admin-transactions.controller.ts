import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import { TransactionsService } from '../../transactions/services/transactions.service';
@ApiTags('Admin / transactions')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminTransactionsController {
    constructor(private readonly service: TransactionsService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('transactions')
    transactions(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, undefined, undefined, true);
    }
}
