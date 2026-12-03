import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
    ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiCreatedResponse,
    ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from "express";
import { ApiDto } from "../../../common/decorators/api-dto.decorator";
import { AuthGuard } from "../../../common/guards/auth.guard";
import type { Authed } from "../../../common/interfaces/actor.interface";
import { DtoValidationPipe } from "../../../common/validation/dto-validation.pipe";
import { ChangePasswordDto } from "../dto/change-password.dto";
import { ConfirmRecoveryDto } from "../dto/confirm-recovery.dto";
import { LoginDto } from "../dto/login.dto";
import { RecoverAccountDto } from "../dto/recover-account.dto";
import { RegisterDto } from "../dto/register.dto";
import { RestoreRecoveryPhraseDto } from "../dto/restore-recovery-phrase.dto";
import { ForgotPasswordDto } from "../dto/forgot-password.dto";
import { ResetPasswordDto } from "../dto/reset-password.dto";
import { PasswordResetService } from "../services/password-reset.service";
import { AuthService } from "../services/auth.service";
const recoveryPhrase = {
    type: 'array' as const,
    items: { type: 'string' as const },
    minItems: 12,
    maxItems: 12,
    description: 'Application recovery words in their original order.',
    example: [
        'amberarch', 'applebay', 'aquabeam', 'arcticbell', 'autumnbird', 'azurebridge',
        'bamboobrook', 'birchcandle', 'bloomcanyon', 'bluecave', 'bravecoast', 'brightcomet',
    ],
};
const recoveryPhraseResponse = {
    type: 'object' as const,
    required: ['recoveryPhrase'],
    properties: { recoveryPhrase },
};
const recoveryChallengeResponse = {
    type: 'object' as const,
    required: ['recoveryPhrase', 'positions', 'challengeToken'],
    properties: {
        recoveryPhrase,
        positions: { type: 'array' as const, items: { type: 'integer' as const, minimum: 1, maximum: 12 }, minItems: 3, maxItems: 3, uniqueItems: true, example: [2, 6, 11] },
        challengeToken: { type: 'string' as const, description: 'Token to submit with the answers to POST /api/v1/auth/confirm.' },
    },
};

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly resets: PasswordResetService,
  ) {}
  @Get('recovery-phrase')
  @UseGuards(AuthGuard)
  @ApiCookieAuth('lab_access')
  @ApiOperation({ summary: 'Get your recovery phrase', description: 'Returns the 12 words for the account identified by the session cookie.' })
  @ApiOkResponse({ description: 'The signed-in account’s recovery phrase.', schema: recoveryPhraseResponse })
  @ApiUnauthorizedResponse({ description: 'Sign-in required or session expired.' })
  @ApiConflictResponse({ description: 'The original phrase still needs to be restored.' })
  recoveryPhrase(@Req() req: Authed) {
      return this.service.getRecoveryPhrase(req.actor);
  }
  @Post('recovery-phrase')
  @UseGuards(AuthGuard)
  @ApiCookieAuth('lab_access')
  @ApiDto(RestoreRecoveryPhraseDto)
  @ApiOperation({ summary: 'Restore your original recovery phrase', description: 'For accounts with a legacy fingerprint. Submit all 12 original words as a space-separated string.' })
  @ApiCreatedResponse({ description: 'The account’s original recovery phrase was restored.', schema: recoveryPhraseResponse })
  @ApiUnauthorizedResponse({ description: 'Sign-in required or session expired.' })
  @ApiBadRequestResponse({ description: 'The submitted words did not match an account awaiting restoration.' })
  restoreRecoveryPhrase(
      @Req() req: Authed,
      @Body(new DtoValidationPipe(RestoreRecoveryPhraseDto)) input: RestoreRecoveryPhraseDto,
  ) {
      return this.service.restoreRecoveryPhrase(req.actor, input.phrase);
  }
  @Post("forgot-password")
  @ApiDto(ForgotPasswordDto)
  async forgot(
    @Req() req: Request,
    @Body(new DtoValidationPipe(ForgotPasswordDto)) b: ForgotPasswordDto,
  ) {
    await this.service.rate(req, "forgot-password", b.email);
    return this.resets.request(b.email);
  }
  @Post("reset-password")
  @ApiDto(ResetPasswordDto)
  async reset(
    @Req() req: Request,
    @Body(new DtoValidationPipe(ResetPasswordDto)) b: ResetPasswordDto,
  ) {
    await this.service.rate(req, "reset-password");
    return this.resets.reset(b);
  }
  @Post("register")
  @ApiDto(RegisterDto)
  @ApiOperation({ summary: "Register a user and start recovery phrase confirmation" })
  @ApiCreatedResponse({ description: "Confirm the selected words to activate the account.", schema: recoveryChallengeResponse })
  async register(
    @Body(new DtoValidationPipe(RegisterDto)) b: RegisterDto,
    @Req() r: Request,
  ) {
    const p = b;
    await this.service.rate(r, "register", p.email);
    return this.service.register(p);
  }
  @Post("confirm")
  @ApiDto(ConfirmRecoveryDto)
  confirm(
    @Body(new DtoValidationPipe(ConfirmRecoveryDto)) b: ConfirmRecoveryDto,
    @Res({ passthrough: true }) r: Response,
  ) {
    return this.service.confirm(b, r);
  }
  @Post("login")
  @ApiDto(LoginDto)
  async login(
    @Body(new DtoValidationPipe(LoginDto)) b: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const p = b;
    await this.service.rate(req, "login", p.email);
    return this.service.login(p, res);
  }
  @Post("recover")
  @ApiDto(RecoverAccountDto)
  @ApiCreatedResponse({ description: "Returns a new phrase and confirmation challenge.", schema: recoveryChallengeResponse })
  async recover(
    @Body(new DtoValidationPipe(RecoverAccountDto)) b: RecoverAccountDto,
    @Req() req: Request,
  ) {
    const p = b;
    await this.service.rate(req, "recover", p.email);
    return this.service.recover(p);
  }
  @Post("refresh")
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.service.rate(req, "refresh");
    return this.service.refresh(req, res);
  }
  @Post("logout")
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.service.logout(req, res);
  }
  @Patch("change-password")
  @UseGuards(AuthGuard)
  @ApiCookieAuth("lab_access")
  @ApiDto(ChangePasswordDto)
  change(
    @Body(new DtoValidationPipe(ChangePasswordDto)) b: ChangePasswordDto,
    @Req() req: Authed,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.change(req.actor, b, res);
  }
}
