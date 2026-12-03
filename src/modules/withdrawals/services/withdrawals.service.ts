import { ConflictException, Injectable } from "@nestjs/common";
import { CacheService } from "../../../infrastructure/redis/cache.service";
import type { Filter } from "mongodb";
import type { Actor } from "../../../common/interfaces/actor.interface";
import type { Row } from "../../../common/models/base.model";
import { addAccountNames, type AccountNameUser } from "../../../common/utils/account-names.util";
import {
  display,
  networks,
  parseUsdCents,
  formatUsd,
  unitsFromUsd,
  USD_WALLET,
} from "../../../common/utils/money.util";
import { newRow, now } from "../../../common/utils/record.util";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { RecordsService } from "../../../infrastructure/database/records.service";
import { AuditService } from "../../audit/services/audit.service";
import { WalletsService } from "../../wallets/services/wallets.service";
import type { CreateWithdrawalDto } from "../dto/create-withdrawal.dto";
import type { WithdrawalModel } from "../models/withdrawal.model";
import { WithdrawalEventsService } from "./withdrawal-events.service";
@Injectable()
export class WithdrawalsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly records: RecordsService,
    private readonly walletService: WalletsService,
    private readonly auditService: AuditService,
    private readonly cache: CacheService,
    private readonly events: WithdrawalEventsService,
  ) { }
  async withdrawal(actor: Actor, input: CreateWithdrawalDto) {
    const cents = parseUsdCents(input.amountUSD);
    const amount = unitsFromUsd(cents, input.asset);
    // Use the existing submission quota during deployment.
    await this.cache.rate("withdrawal-challenge:" + actor.id, 4, 600);

    const withdrawal: WithdrawalModel = newRow({
      ...input,
      userId: actor.id,
      amountUSD: formatUsd(cents),
      amount: display(amount, input.asset),
      network: networks[input.asset],
      status: "pending",
      mode: "simulation",
    });
    await this.db.tx(async (session) => {
      // Withdrawals draw on the shared USD balance: the chosen asset first, then the user's other wallets.
      // Withdrawals come out of the single USD balance, so exactly the requested amount is removed.
      // The coin on the request is only a label.
      const funding = await this.walletService.planFunding(
        session,
        actor.id,
        USD_WALLET,
        cents,
      );
      for (const part of funding) {
        await this.walletService.changeWallet(
          session,
          actor.id,
          part.asset,
          { available: -part.units, reserved: part.units },
          `withdrawal:${withdrawal._id}:reserve:${part.asset}`,
          "withdrawal_reserved",
          withdrawal._id,
          part.units,
        );
      }
      withdrawal.funding = funding.map((part) => ({
        asset: part.asset,
        units: part.units.toString(),
      }));
      await this.db
        .c<WithdrawalModel>("withdrawals")
        .insertOne(withdrawal, { session });

      // A reservation is not a completed payout. Keep its transaction pending
      // until an administrator approves or rejects the withdrawal.
      await this.db.c("transactions").updateOne(
        { reference: withdrawal._id, kind: "withdrawal_reserved" },
        { $set: { status: "pending" } },
        { session },
      );
    });

    await this.events.publish(actor.id);
    return this.withAccountName(withdrawal);
  }

  async reviewWithdrawal(
    a: Actor,
    id: string,
    action: "approve" | "reject",
    reason?: string,
  ) {
    const reviewed = await this.db.tx(async (s) => {
      const r = await this.records.get<WithdrawalModel>(
        "withdrawals",
        id,
        {},
        s,
      );
      // Approving or rejecting is final, so only pending withdrawals can be reviewed.
      if (r.status !== "pending")
        throw new ConflictException("Invalid withdrawal state");
      const status: WithdrawalModel['status'] =
        action === "approve" ? "approved" : "rejected";
      const n = this.walletService.money(r.amount, r.asset);
      // Release or settle exactly the wallets that were reserved; older records used a single wallet.
      const parts = r.funding?.length
        ? r.funding.map((part) => ({
            asset: part.asset,
            units: BigInt(part.units),
            suffix: `:${part.asset}`,
          }))
        : [{ asset: r.asset, units: n, suffix: "" }];
      await this.db
        .c("withdrawals")
        .updateOne(
          { _id: id },
          {
            $set: {
              status,
              reviewedBy: a.id,
              reviewedAt: now(),
              reason: reason || "",
            },
          },
          { session: s },
        );
      // Approval pays the withdrawal out; rejection returns the funds.
      await this.db.c("transactions").updateOne(
        { reference: id, kind: "withdrawal_reserved" },
        { $set: { status: action === "approve" ? "completed" : "rejected" } },
        { session: s },
      );
      for (const part of parts)
        await this.walletService.changeWallet(
          s,
          r.userId,
          part.asset,
          {
            reserved: -part.units,
            available: action === "reject" ? part.units : 0n,
          },
          `withdrawal:${id}:${action}${part.suffix}`,
          action === "reject" ? "withdrawal_released" : "demo_withdrawal",
          id,
          part.units,
        );
      await this.auditService.audit(a, "withdrawal." + action, id, s);
      return { ...r, status };
    });
    await this.events.publish(reviewed.userId);
    return this.withAccountName(reviewed);
  }
  private async withAccountName<T extends WithdrawalModel>(record: T) {
    const [result] = await addAccountNames([record], userIds =>
      this.db.c<AccountNameUser>("users").find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray());
    return result;
  }
  async list(
    a: Actor,
    page: number,
    status?: string,
    search?: string,
    admin = false,
  ) {
    const result = await this.records.list<WithdrawalModel>(
      a, "withdrawals", page, status, search, admin,
    );
    return {
      ...result, data: await addAccountNames(result.data, userIds =>
        this.db.c<AccountNameUser>("users").find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray())
    };
  }
  async get(id: string, filter: Filter<Row> = {}) {
    return this.withAccountName(await this.records.get<WithdrawalModel>("withdrawals", id, filter));
  }
}