import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CreateExpertTraderDto } from '../../expert-traders/dto/create-expert-trader.dto';
import { UpdateExpertTraderDto } from '../../expert-traders/dto/update-expert-trader.dto';
import { expertTraderPageSchema, expertTraderSchema } from '../../expert-traders/dto/expert-trader-response.schema';
import { ExpertTradersService } from '../../expert-traders/services/expert-traders.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('Admin / expert-traders')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminExpertTradersController {
    constructor(private readonly service: ExpertTradersService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('expert-traders')
    @ApiOkResponse({ description: 'Expert traders with their display fields and copier counts.', schema: expertTraderPageSchema })
    traders(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, undefined, undefined, true);
    }
    @Post('expert-traders')
    @ApiDto(CreateExpertTraderDto)
    @ApiCreatedResponse({ description: 'The created expert trader.', schema: expertTraderSchema })
    addTrader(
        @Req() r: Authed, 
        @Body(new DtoValidationPipe(CreateExpertTraderDto)) b: CreateExpertTraderDto
    ) {
        return this.service.saveCatalog(r.actor, b);
    }
    @Patch('expert-traders/:id')
    @ApiDto(UpdateExpertTraderDto)
    @ApiOkResponse({ description: 'The updated expert trader.', schema: expertTraderSchema })
    editTrader(
        @Req() r: Authed, 
        @Param('id') i: string, 
        @Body(new DtoValidationPipe(UpdateExpertTraderDto)) b: UpdateExpertTraderDto
    ) {
        return this.service.saveCatalog(r.actor, b, id(i));
    }
    @Delete('expert-traders/:id')
    @ApiOkResponse({ description: 'The deactivated expert trader.', schema: expertTraderSchema })
    deleteTrader(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.deactivate(r.actor, id(i));
    }
}
