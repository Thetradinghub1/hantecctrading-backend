import { Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { UpdateDepositAddressDto } from '../../deposit-addresses/dto/update-deposit-address.dto';
import { DepositAddressesService } from '../../deposit-addresses/services/deposit-addresses.service';
@ApiTags('Admin / deposit-addresses')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminDepositAddressesController {
    constructor(private readonly service: DepositAddressesService) { }
    @Get('deposit-addresses')
    addresses() {
        return this.service.addresses();
    }
    @Patch('deposit-addresses/:asset')
    @ApiDto(UpdateDepositAddressDto)
    setAddress(
        @Req() r: Authed, 
        @Param('asset') a: string, 
        @Body(new DtoValidationPipe(UpdateDepositAddressDto)) b: UpdateDepositAddressDto
    ) {
        return this.service.setAddress(r.actor, v.parse(v.asset, a), b);
    }
}
