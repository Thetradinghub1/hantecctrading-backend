import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CreateInvestmentPlanDto } from '../../investment-plans/dto/create-investment-plan.dto';
import { UpdateInvestmentPlanDto } from '../../investment-plans/dto/update-investment-plan.dto';
import { InvestmentPlansService } from '../../investment-plans/services/investment-plans.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('Admin / investment-plans')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminInvestmentPlansController {
    constructor(private readonly service: InvestmentPlansService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('investment-plans')
    plans(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, undefined, undefined, true);
    }
    @Post('investment-plans')
    @ApiDto(CreateInvestmentPlanDto)
    addPlan(
        @Req() r: Authed, 
        @Body(new DtoValidationPipe(CreateInvestmentPlanDto)) b: CreateInvestmentPlanDto
    ) {
        return this.service.saveCatalog(r.actor, b);
    }
    @Patch('investment-plans/:id')
    @ApiDto(UpdateInvestmentPlanDto)
    editPlan(
        @Req() r: Authed, 
        @Param('id') i: string, 
        @Body(new DtoValidationPipe(UpdateInvestmentPlanDto)) b: UpdateInvestmentPlanDto
    ) {
        return this.service.saveCatalog(r.actor, b, id(i));
    }
    @Delete('investment-plans/:id')
    @ApiOperation({ summary: 'Permanently delete an investment plan' })
    @ApiOkResponse({ description: 'Plan deleted. Returns the plan data with isActive set to false.' })
    @ApiNotFoundResponse({ description: 'Investment plan not found.' })
    deletePlan(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.deletePlan(r.actor, id(i));
    }
}
