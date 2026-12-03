import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/guards/auth.guard';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { InvestmentPlansService } from '../services/investment-plans.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('investment-plans')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class InvestmentPlansController {
    constructor(private readonly service: InvestmentPlansService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('investment-plans')
    plans(
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.catalog(query.page);
    }
    @Get('investment-plans/:id')
    plan(
        @Param('id') i: string
    ) {
        return this.service.get(id(i), { isActive: true });
    }
}
