import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { CardTopUpDto, CreateCardDto } from '../dto/card.dto';
import { CardsService } from '../services/cards.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('cards')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller('cards')
export class CardsController {
    constructor(private readonly service: CardsService) { }
    @Get()
    list(@Req() r: Authed) {
        return this.service.list(r.actor);
    }
    @Post()
    @ApiDto(CreateCardDto)
    add(@Req() r: Authed, @Body(new DtoValidationPipe(CreateCardDto)) b: CreateCardDto) {
        return this.service.add(r.actor, b);
    }
    @Patch(':id/default')
    setDefault(@Req() r: Authed, @Param('id') i: string) {
        return this.service.setDefault(r.actor, id(i));
    }
    @Post(':id/topup')
    @ApiDto(CardTopUpDto)
    topUp(@Req() r: Authed, @Param('id') i: string, @Body(new DtoValidationPipe(CardTopUpDto)) b: CardTopUpDto) {
        return this.service.topUp(r.actor, id(i), b);
    }
    @Delete(':id')
    remove(@Req() r: Authed, @Param('id') i: string) {
        return this.service.remove(r.actor, id(i));
    }
}
