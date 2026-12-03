import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Actor } from "../../../common/interfaces/actor.interface";
import { scales, usdCents } from "../../../common/utils/money.util";
import { now } from "../../../common/utils/record.util";
import { userProjection } from "../../../common/utils/user-projection.util";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { RecordsService } from "../../../infrastructure/database/records.service";
import { AuditService } from "../../audit/services/audit.service";
import type { SaveCardDto } from "../dto/save-card.dto";
import type { UpdateProfileDto } from "../dto/update-profile.dto";
import type { UpdateUserStatusDto } from "../dto/update-user-status.dto";
import type { WalletModel } from "../../wallets/models/wallet.model";
import { WalletsService } from "../../wallets/services/wallets.service";
import type { UserModel } from "../models/user.model";

function detectBrand(pan: string): string {
  if (/^4/.test(pan)) return "visa";
  if (/^5[1-5]/.test(pan) || /^2[2-7]/.test(pan)) return "mastercard";
  if (/^3[47]/.test(pan)) return "amex";
  if (/^506(0|1|2)/.test(pan) || /^65/.test(pan)) return "verve";
  if (/^6(011|5)/.test(pan)) return "discover";
  return "other";
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly records: RecordsService,
    private readonly auditService: AuditService,
    private readonly walletService: WalletsService,
  ) {}

  async me(a: Actor) {
    const u = await this.db
      .c<UserModel>("users")
      .findOne({ _id: a.id, status: "active" }, { projection: userProjection });
    return u;
  }

  async profile(a: Actor, p: UpdateProfileDto) {
    await this.db
      .c("users")
      .updateOne({ _id: a.id, status: "active" }, { $set: { ...p, updatedAt: now() } });
    return this.me(a);
  }

  // ---------------------------------------------------------------------------
  // CARDS
  // ---------------------------------------------------------------------------

  async getCard(actor: Actor) {
    const user = await this.db.c<UserModel>("users").findOne(
      { _id: actor.id, status: "active" },
      {
        projection: {
          _id: 0,
          "card.brand": 1,
          "card.last4": 1,
          "card.expirationDay": 1,
          "card.expirationMonth": 1,
          "card.expirationYear": 1,
          "card.savedAt": 1,
        },
      },
    );
    if (!user?.card) throw new NotFoundException("No card saved");
    return user.card;
  }

  async saveCard(actor: Actor, input: SaveCardDto) {
    // The full PAN and CVV exist ONLY inside this function scope.
    // They are never written to the DB and never returned.
    const card = {
      brand: detectBrand(input.cardNumber),
      last4: input.cardNumber.slice(-4),
      ...(input.expirationDay === undefined ? {} : { expirationDay: input.expirationDay }),
      expirationMonth: input.expirationMonth,
      expirationYear: input.expirationYear,
      savedAt: now(),
    };

    const result = await this.db.c<UserModel>("users").updateOne(
      { _id: actor.id, status: "active" },
      { $set: { card, updatedAt: now() } },
    );

    if (!result.matchedCount)
      throw new NotFoundException("User not found");

    await this.auditService.audit(actor, "user.card.saved", actor.id);

    return card;
  }

  async deleteCard(actor: Actor) {
    await this.db
      .c("users")
      .updateOne(
        { _id: actor.id },
        { $unset: { card: "" }, $set: { updatedAt: now() } },
      );

    await this.auditService.audit(actor, "user.card.deleted", actor.id);
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // ADMIN
  // ---------------------------------------------------------------------------

  async userStatus(
    a: Actor,
    id: string,
    status: UpdateUserStatusDto["status"],
  ) {
    return this.db.tx(async (s) => {
      const u = await this.records.get<UserModel>("users", id, { role: "user", status: { $ne: "deleted" } }, s);
      if (u.status === "pending")
        throw new ConflictException(
          "Pending accounts must finish confirmation",
        );
      await this.db
        .c("users")
        .updateOne({ _id: id }, { $set: { status } }, { session: s });
      if (status === "suspended")
        await this.db.c("sessions").deleteMany({ userId: id }, { session: s });
      await this.auditService.audit(a, "user.status", id, s);
      return { ok: true };
    });
  }

  /**
   * Sets a user's total available USD balance. The difference between the
   * current and requested balance is applied to the user's USDT wallet
   * (1 USDT = 1 USD) and recorded as a ledger transaction.
   */
  async setBalance(a: Actor, id: string, balance: string) {
    const [whole, fraction = ""] = balance.split(".");
    const targetCents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));

    return this.db.tx(async (s) => {
      await this.records.get<UserModel>(
        "users",
        id,
        { role: "user", status: { $ne: "deleted" } },
        s,
      );
      const wallets = await this.db
        .c<WalletModel>("wallets")
        .find({ userId: id }, { session: s })
        .toArray();

      let currentCents = 0n;
      let usdtCents = 0n;
      for (const wallet of wallets) {
        const cents = usdCents(BigInt(wallet.available), wallet.asset);
        currentCents += cents;
        if (wallet.asset === "USDT") usdtCents = cents;
      }

      const deltaCents = targetCents - currentCents;
      if (deltaCents !== 0n) {
        if (usdtCents + deltaCents < 0n)
          throw new BadRequestException(
            "Balance cannot be lower than the value of the user's non-USDT holdings",
          );
        const deltaUnits = deltaCents * (10n ** BigInt(scales.USDT) / 100n);
        const reference = randomUUID();
        await this.walletService.changeWallet(
          s,
          id,
          "USDT",
          { available: deltaUnits },
          `user:${id}:balance:${reference}`,
          deltaCents > 0n ? "admin_balance_credit" : "admin_balance_debit",
          reference,
          deltaUnits < 0n ? -deltaUnits : deltaUnits,
        );
      }
      await this.auditService.audit(a, "user.balance", id, s);

      return {
        ok: true,
        currency: "USD" as const,
        balance: `${targetCents / 100n}.${(targetCents % 100n).toString().padStart(2, "0")}`,
      };
    });
  }

  /**
   * Resolves who should receive a message: the given users, or every user
   * with role "user" who is not suspended or deleted.
   */
  async messageRecipients(all: boolean, userIds: string[]) {
    const filter = {
      role: "user",
      status: { $nin: ["suspended", "deleted"] },
      ...(all ? {} : { _id: { $in: [...new Set(userIds)] } }),
    };
    const users = await this.db
      .c<UserModel>("users")
      .find(filter as never, { projection: { email: 1 } })
      .toArray();
    return users
      .filter((u) => u.email)
      .map((u) => ({ id: u._id, email: u.email }));
  }

  async deleteUser(actor: Actor, id: string) {
    await this.db.tx(async (session) => {
      const users = this.db.c<UserModel>("users");
      const result = await users.updateOne(
        { _id: id, role: "user", status: { $ne: "deleted" } },
        {
          $set: {
            status: "deleted",
            email: "deleted:" + id,
            fullName: "Deleted user",
            passwordHash: "",
            updatedAt: now(),
          },
          $unset: {
            phoneNumber: "",
            demoPaymentMethod: "",
            card: "",
            phraseKey: "",
            recoveryPhrase: "",
            challengeId: "",
            challengePositions: "",
            challengeDigests: "",
            challengeExpires: "",
            challengeAttempts: "",
          },
        },
        { session },
      );
      if (!result.matchedCount) {
        const deleted = await users.findOne(
          { _id: id, role: "user", status: "deleted" },
          { session, projection: { _id: 1 } },
        );
        if (!deleted) throw new NotFoundException("User not found");
        return;
      }

      await this.db.c("sessions").deleteMany({ userId: id }, { session });
      await this.db.c("password_resets").deleteMany({ userId: id }, { session });
      await this.auditService.audit(actor, "user.delete", id, session);
    });
  }

  async list(
    a: Actor,
    page: number,
    status?: string,
    search?: string,
    admin = false,
  ) {
    const result = await this.records.list<UserModel>(
      a,
      "users",
      page,
      status,
      search,
      admin,
    );
    if (!admin || result.data.length === 0) return result;

    const wallets = await this.db
      .c<WalletModel>("wallets")
      .find({ userId: { $in: result.data.map((user) => user._id) } })
      .toArray();
    const cents = new Map<string, bigint>();
    for (const wallet of wallets) {
      cents.set(
        wallet.userId,
        (cents.get(wallet.userId) ?? 0n) +
          usdCents(BigInt(wallet.available), wallet.asset),
      );
    }
    return {
      ...result,
      data: result.data.map((user) => {
        const total = cents.get(user._id) ?? 0n;
        return {
          ...user,
          currency: "USD" as const,
          balance: `${total / 100n}.${(total % 100n).toString().padStart(2, "0")}`,
        };
      }),
    };
  }
}