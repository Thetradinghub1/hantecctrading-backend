import { Body, Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBadRequestResponse, ApiCookieAuth, ApiCreatedResponse, ApiHeader, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import { SaveCardDto } from '../dto/save-card.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { UsersService } from '../services/users.service';

const testCardResponse = {
    type: 'object' as const,
    required: ['last4', 'expirationMonth'],
    properties: {
        brand: { type: 'string' as const, example: 'visa' },
        savedAt: { type: 'string' as const, format: 'date-time' },
        last4: { type: 'string' as const, pattern: '^\\d{4}$', example: '4242' },
        expirationDay: { type: 'integer' as const, minimum: 1, maximum: 31, example: 28 },
        expirationMonth: { type: 'integer' as const, minimum: 1, maximum: 12, example: 2 },
        expirationYear: { type: 'integer' as const, example: 2035 },
    },
};

@ApiTags('users')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard)
@Controller()
export class UsersController {
    constructor(private readonly service: UsersService) { }
    @Get('users/me')
    @ApiOperation({ summary: 'Get your user profile' })
    me(
        @Req() r: Authed
    ) {
        return this.service.me(r.actor);
    }
    @Patch('users/me')
    @ApiDto(UpdateProfileDto)
    @ApiOperation({ summary: 'Update your profile' })
    profile(
        @Req() r: Authed, 
        @Body(new DtoValidationPipe(UpdateProfileDto)) b: UpdateProfileDto
    ) {
        return this.service.profile(r.actor, b);
    }
    @Get('users/me/card')
    @ApiOperation({ summary: 'Get your saved test card' })
    @ApiOkResponse({ description: 'The saved card’s last four digits and expiration details.', schema: testCardResponse })
    @ApiUnauthorizedResponse({ description: 'Sign-in required or session expired.' })
    @ApiNotFoundResponse({ description: 'The signed-in user has no saved test card.' })
    card(@Req() req: Authed) {
        return this.service.getCard(req.actor);
    }

    @Post('users/me/card')
    @ApiOperation({ summary: 'Save or replace your test card', description: 'The backend validates the card number and CVV format during submission and stores the last four digits and expiration details.' })
    @ApiHeader({ name: 'X-App-Request', required: true, schema: { type: 'string', enum: ['sandbox'], default: 'sandbox' } })
    @ApiDto(SaveCardDto)
    @ApiCreatedResponse({ description: 'The saved test card.', schema: testCardResponse })
    @ApiBadRequestResponse({ description: 'Invalid card number, expiration date, or CVV format.' })
    @ApiUnauthorizedResponse({ description: 'Sign-in required or session expired.' })
    saveCard(@Req() req: Authed, @Body(new DtoValidationPipe(SaveCardDto)) input: SaveCardDto) {
        return this.service.saveCard(req.actor, input);
    }
}
