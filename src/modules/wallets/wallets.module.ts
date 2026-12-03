import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { AuthModule } from "../auth/auth.module";
import { WalletsController } from "./controllers/wallets.controller";
import { WalletsService } from "./services/wallets.service";
@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [WalletsController],
  providers: [WalletsService],
  exports: [WalletsService],
})
export class WalletsModule {}
