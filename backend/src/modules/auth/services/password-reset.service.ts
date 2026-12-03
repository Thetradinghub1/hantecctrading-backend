import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { config } from "../../../config/config";
import { hashPassword, mac } from "../../../common/utils/crypto.util";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { MailService } from "../../../infrastructure/mail/mail.service";
import type { UserModel } from "../../users/models/user.model";
import type { PasswordResetModel } from "../models/password-reset.model";
import type { ResetPasswordDto } from "../dto/reset-password.dto";
@Injectable()
export class PasswordResetService {
  private readonly cfg = config();
  private readonly logger = new Logger(PasswordResetService.name);
  constructor(
    private readonly db: DatabaseService,
    private readonly mail: MailService,
  ) {}
  private digest(token: string) {
    return mac(this.cfg.jwt, "reset:" + token);
  }
  private version(hash: string) {
    return mac(this.cfg.jwt, "password-version:" + hash);
  }
  async request(email: string) {
    this.mail.requireMail();
    this.mail.frontendUrl("/");
    const user = await this.db
      .c<UserModel>("users")
      .findOne({ email, role: "user", status: "active" });
    const response = {
      message: "If an eligible account exists, a reset link will be sent.",
    };

    if (!user) return response;
    const token = randomBytes(32).toString("hex");
    const id = this.digest(token);
    // Only the newest link works: older unused links for this account are revoked.
    await this.db.c("password_resets").deleteMany({ userId: user._id });
    await this.db
      .c<PasswordResetModel>("password_resets")
      .insertOne({
        _id: id,
        userId: user._id,
        passwordVersion: this.version(user.passwordHash),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 15 * 60000),
      });
    // Send in the background so the response time does not reveal whether the account exists.
    void this.mail.reset(user.email, token).catch(async () => {
      await this.db.c("password_resets").deleteOne({ _id: id }).catch(() => undefined);
      this.logger.warn("Password reset email delivery failed");
    });
    return response;
  }
  async reset(p: ResetPasswordDto) {
    if (p.password !== p.confirmPassword)
      throw new BadRequestException("Passwords do not match");
    const id = this.digest(p.token);
    const invalid = () =>
      new BadRequestException("Invalid or expired reset link");
    const found = await this.db
      .c<PasswordResetModel>("password_resets")
      .findOne({ _id: id, expiresAt: { $gt: new Date() } });
    if (!found) throw invalid();
    const hash = await hashPassword(p.password);
    return this.db.tx(async (s) => {
      const token = await this.db
        .c<PasswordResetModel>("password_resets")
        .findOneAndDelete(
          { _id: id, expiresAt: { $gt: new Date() } },
          { session: s },
        );
      if (!token) throw invalid();
      const user = await this.db
        .c<UserModel>("users")
        .findOne(
          { _id: token.userId, role: "user", status: "active" },
          { session: s },
        );
      if (!user || this.version(user.passwordHash) !== token.passwordVersion)
        throw invalid();
      const updated = await this.db
        .c("users")
        .updateOne(
          { _id: user._id, passwordHash: user.passwordHash },
          { $set: { passwordHash: hash, updatedAt: new Date() } },
          { session: s },
        );
      if (!updated.matchedCount) throw invalid();
      await this.db
        .c("sessions")
        .deleteMany({ userId: user._id }, { session: s });
      await this.db
        .c("password_resets")
        .deleteMany({ userId: user._id }, { session: s });
      return { ok: true };
    });
  }
}
