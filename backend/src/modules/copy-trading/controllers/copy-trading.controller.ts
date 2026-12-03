import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CreateCopyTradeDto } from '../dto/create-copy-trade.dto';
import { CopyTradingService } from '../services/copy-trading.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('copy-trading')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class CopyTradingController {
    constructor(private readonly service: CopyTradingService) { }
    @Post('copy-trading')
    @ApiDto(CreateCopyTradeDto)
    copy(
        @Req() r: Authed, 
        @Body(new DtoValidationPipe(CreateCopyTradeDto)) b: CreateCopyTradeDto
    ) {
        return this.service.allocation(r.actor, b);
    }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('copy-trading')
    copies(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page);
    }
    @Get('copy-trading/:id')
    copyOne(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.get(id(i), { userId: r.actor.id });
    }
    @Patch('copy-trading/:id/stop')
    stop(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.close(r.actor, id(i));
    }
}
