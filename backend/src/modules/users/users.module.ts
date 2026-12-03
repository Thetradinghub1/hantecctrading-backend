import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { WalletsModule } from "../wallets/wallets.module";
import { UsersController } from "./controllers/users.controller";
import { UsersService } from "./services/users.service";
@Module({
  imports: [DatabaseModule, AuditModule, AuthModule, WalletsModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
