import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CreateInvestmentDto } from '../dto/create-investment.dto';
import { InvestmentsService } from '../services/investments.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('investments')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class InvestmentsController {
    constructor(private readonly service: InvestmentsService) { }
    @Post('investments')
    @ApiDto(CreateInvestmentDto)
    invest(
        @Req() r: Authed, 
        @Body(new DtoValidationPipe(CreateInvestmentDto)) b: CreateInvestmentDto
    ) {
        return this.service.allocation(r.actor, b);
    }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @ApiQuery({ name: 'status', required: false, type: String })
    @Get('investments')
    investments(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, query.status);
    }
    @Get('investments/:id')
    investOne(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.get(id(i), { userId: r.actor.id });
    }
}
