import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiQuery, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ApiDto } from '../../../common/decorators/api-dto.decorator';
import { AdminGuard } from '../../../common/guards/admin.guard';
import { AuthGuard } from '../../../common/guards/auth.guard';
import type { Authed } from '../../../common/interfaces/actor.interface';
import { ListQueryDto } from '../../../common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../../../common/validation/dto-validation.pipe';
import * as v from '../../../common/validation/validation';
import { BulkMessageDto } from '../../users/dto/bulk-message.dto';
import { UpdateUserBalanceDto } from '../../users/dto/update-user-balance.dto';
import { UpdateUserStatusDto } from '../../users/dto/update-user-status.dto';
import { MailService } from '../../../infrastructure/mail/mail.service';
import { UsersService } from '../../users/services/users.service';
const id = (s: string) => v.parse<string>(v.id, s);
@ApiTags('Admin / users')
@ApiCookieAuth('lab_access')
@UseGuards(AuthGuard, AdminGuard)
@Controller('admin')
export class AdminUsersController {
    constructor(private readonly service: UsersService, private readonly mail: MailService) { }
    @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; 10 records per page' })
    @ApiQuery({ name: 'status', required: false, type: String })
    @ApiQuery({ name: 'search', required: false, type: String })
    @Get('users')
    users(
        @Req() r: Authed, 
        @Query(new DtoValidationPipe(ListQueryDto)) query: ListQueryDto
    ) {
        return this.service.list(r.actor, query.page, query.status, query.search, true);
    }
    @Delete('users/:id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a user account', description: 'Revokes sessions and removes profile and sign-in data. Transaction and audit records retain their original user ID.' })
    @ApiNoContentResponse({ description: 'User account deleted.' })
    @ApiUnauthorizedResponse({ description: 'Sign-in required.' })
    @ApiForbiddenResponse({ description: 'Administrator access or the required mutation header is missing.' })
    @ApiNotFoundResponse({ description: 'No user account matches this ID.' })
    deleteUser(@Req() req: Authed, @Param('id') userId: string) {
        return this.service.deleteUser(req.actor, id(userId));
    }

    @Patch('users/:id/status')
    @ApiDto(UpdateUserStatusDto)
    changeUser(
        @Req() r: Authed, 
        @Param('id') i: string, 
        @Body(new DtoValidationPipe(UpdateUserStatusDto)) b: UpdateUserStatusDto
    ) {
        return this.service.userStatus(r.actor, id(i), b.status);
    }

    @Patch('users/:id/balance')
    @ApiDto(UpdateUserBalanceDto)
    @ApiOperation({ summary: "Set a user's total USD balance", description: "Adjusts the user's USDT wallet so their total available balance equals the requested USD amount, and records a ledger transaction." })
    @ApiNotFoundResponse({ description: 'No user account matches this ID.' })
    setBalance(
        @Req() r: Authed,
        @Param('id') i: string,
        @Body(new DtoValidationPipe(UpdateUserBalanceDto)) b: UpdateUserBalanceDto
    ) {
        return this.service.setBalance(r.actor, id(i), b.balance);
    }

    @Post('users/message')
    @HttpCode(HttpStatus.ACCEPTED)
    @ApiDto(BulkMessageDto)
    @ApiOperation({ summary: 'Email a message to many users', description: 'Sends one email to each selected user, or to every eligible user when all is true. Delivery runs in the background.' })
    async sendMessage(
        @Req() r: Authed,
        @Body(new DtoValidationPipe(BulkMessageDto)) b: BulkMessageDto
    ) {
        this.mail.requireMail();
        const from = await this.mail.resolveFrom(b.from);
        const recipients = await this.service.messageRecipients(b.all, b.userIds);
        if (!recipients.length)
            throw new BadRequestException('No eligible recipients');
        void this.mail.broadcast(recipients.map(x => x.email), b.subject, b.message, from);
        const requested = new Set(b.userIds).size;
        return { queued: recipients.length, skipped: b.all ? 0 : Math.max(0, requested - recipients.length) };
    }
}
