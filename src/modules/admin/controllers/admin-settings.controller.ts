import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiConflictResponse, ApiCookieAuth, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import { CreateSettingsDto, UpdateSettingsDto } from '../../settings/dto/settings.dto';
import { SettingsService } from '../../settings/services/settings.service';
@ApiTags('Admin / settings')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminSettingsController {
    constructor(private readonly service: SettingsService) { }
    @Get('settings')
    @ApiOperation({ summary: 'Get platform settings', description: 'Returns the saved settings, or defaults with configured=false if none have been created yet.' })
    get() {
        return this.service.get();
    }
    @Post('settings')
    @HttpCode(HttpStatus.CREATED)
    @ApiDto(CreateSettingsDto)
    @ApiOperation({ summary: 'Create platform settings', description: 'Creates the single settings record. Fails if it already exists.' })
    @ApiConflictResponse({ description: 'Settings already exist.' })
    create(@Req() r: Authed, @Body(new DtoValidationPipe(CreateSettingsDto)) b: CreateSettingsDto) {
        return this.service.create(r.actor, b);
    }
    @Patch('settings')
    @ApiDto(UpdateSettingsDto)
    @ApiOperation({ summary: 'Update platform settings', description: 'Updates only the fields you send.' })
    @ApiNotFoundResponse({ description: 'Settings have not been created yet.' })
    update(@Req() r: Authed, @Body(new DtoValidationPipe(UpdateSettingsDto)) b: UpdateSettingsDto) {
        return this.service.update(r.actor, b);
    }
}
