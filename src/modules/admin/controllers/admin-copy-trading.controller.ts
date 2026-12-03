import { Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CopyTradingService } from '../../copy-trading/services/copy-trading.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('Admin / copy-trading')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminCopyTradingController {
    constructor(private readonly service: CopyTradingService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('copy-trading')
    copies(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, undefined, undefined, true);
    }
    @Post('copy-trading/:id/close')
    closeCopy(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.close(r.actor, id(i));
    }
}
