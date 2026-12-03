import { Module } from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { AuthGuard } from '../../common/guards/auth.guard';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { MailModule } from '../../infrastructure/mail/mail.module';
import { PasswordResetService } from './services/password-reset.service';
import { AuthController } from './controllers/auth.controller';
import { AuthService } from './services/auth.service';
@Module({ imports: [DatabaseModule, RedisModule, MailModule], controllers: [AuthController], providers: [PasswordResetService, AuthService, AuthGuard, AdminGuard], exports: [AuthService, AuthGuard, AdminGuard, RedisModule] })
export class AuthModule {
}
