import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiNoContentResponse, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CreateAdminInvestmentDto } from '../../investments/dto/create-investment.dto';
import { InvestmentsService } from '../../investments/services/investments.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('Admin / investments')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminInvestmentsController {
    constructor(private readonly service: InvestmentsService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @ApiQuery({ name: 'status', required: false, type: String })
    @Get('investments')
    investments(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, query.status, undefined, true);
    }
    @Post('investments')
    @ApiOperation({ summary: 'Open an investment for a user' })
    @ApiDto(CreateAdminInvestmentDto)
    @ApiResponse({ status: 201, description: 'Investment opened with funds from the user wallet' })
    @ApiResponse({ status: 400, description: 'Invalid request, amount outside plan limits, or insufficient funds' })
    @ApiResponse({ status: 404, description: 'Active user, active plan, or wallet unavailable' })
    openInvestment(
        @Req() r: Authed,
        @Body(new DtoValidationPipe(CreateAdminInvestmentDto)) body: CreateAdminInvestmentDto
    ) {
        return this.service.openForUser(r.actor, body);
    }
    @Delete('investments/:id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete an investment record without changing the user wallet balance' })
    @ApiNoContentResponse({ description: 'Investment deleted.' })
    async deleteInvestment(@Req() r: Authed, @Param('id') i: string) {
        await this.service.delete(r.actor, id(i));
    }

    @Post('investments/:id/close')
    closeInvestment(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.close(r.actor, id(i));
    }
}
