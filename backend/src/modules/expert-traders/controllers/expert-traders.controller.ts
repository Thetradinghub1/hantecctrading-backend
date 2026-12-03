import { Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { expertTraderPageSchema, expertTraderSchema } from '../dto/expert-trader-response.schema';
import { ExpertTradersService } from '../services/expert-traders.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('expert-traders')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class ExpertTradersController {
    constructor(private readonly service: ExpertTradersService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('expert-traders')
    @ApiOkResponse({ description: 'Active expert traders with their display fields and copier counts.', schema: expertTraderPageSchema })
    traders(
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.catalog(query.page);
    }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @Get('expert-traders/following')
    following(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.following(r.actor, query.page);
    }
    @Get('expert-traders/:id')
    @ApiOkResponse({ description: 'The active expert trader.', schema: expertTraderSchema })
    trader(
        @Param('id') i: string
    ) {
        return this.service.get(id(i), { active: true });
    }
    @Post('expert-traders/:id/follow')
    follow(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.follow(r.actor, id(i));
    }
    @Delete('expert-traders/:id/follow')
    unfollow(
        @Req() r: Authed, 
        @Param('id') i: string
    ) {
        return this.service.unfollow(r.actor, id(i));
    }
}
