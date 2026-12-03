import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Actor } from "../../../common/interfaces/actor.interface";
import type { Row } from "../../../common/models/base.model";
import { pageOf } from "../../../common/pagination/pagination.util";
import { newRow, now } from "../../../common/utils/record.util";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { RecordsService } from "../../../infrastructure/database/records.service";
import { CacheService } from "../../../infrastructure/redis/cache.service";
import { AuditService } from "../../audit/services/audit.service";
import type { CreateExpertTraderDto } from "../../expert-traders/dto/create-expert-trader.dto";
import type { CreateInvestmentPlanDto } from "../../investment-plans/dto/create-investment-plan.dto";
import type { InvestmentPlanModel } from "../../investment-plans/models/investment-plan.model";
@Injectable()
export class CatalogService {
  constructor(
    private readonly db: DatabaseService,
    private readonly records: RecordsService,
    private readonly cache: CacheService,
    private readonly auditService: AuditService,
  ) {}
  async catalog<T extends Row = Row>(name: "plans" | "traders", page: number) {
    const activeField = name === "plans" ? "isActive" : "active";
    const all = await this.cache.catalog<T[]>(
      name,
      name === "plans" ? 864000 : 86400,
      () =>
        this.db
          .c(name)
          .find<T>({ [activeField]: true })
          .sort({ createdAt: -1, _id: -1 })
          .limit(1001)
          .toArray(),
    );
    if (all.length > 1000) return this.db.page<T>(name, { [activeField]: true }, page);
    return pageOf(all, page);
  }
  async saveCatalog<T extends Row = Row>(
    a: Actor,
    name: "plans" | "traders",
    p:
      | CreateInvestmentPlanDto
      | CreateExpertTraderDto
      | { active: false }
      | { isActive: false },
    id?: string,
  ) {
    const targetId = id || randomUUID();
    return this.cache.mutate(name, () =>
      this.db.tx(async (s) => {
        if (id) {
          await this.records.get(name, id, {}, s);
          await this.db
            .c(name)
            .updateOne(
              { _id: id },
              {
                $set: { ...p, updatedAt: now(), updatedBy: a.id },
              },
              { session: s },
            );
        } else {
          const r = {
            ...newRow({
              ...p,
              ...(name === "traders" ? { mode: "simulation" } : {}),
              updatedBy: a.id,
            }),
            _id: targetId,
          };
          await this.db.c(name).insertOne(r, { session: s });
        }
        await this.auditService.audit(a, name + ".save", targetId, s);
        return this.records.get<T>(name, targetId, {}, s);
      }),
    );
  }
  async deletePlan(actor: Actor, id: string) {
    return this.cache.mutate("plans", () =>
      this.db.tx(async (session) => {
        const plan = await this.db
          .c<InvestmentPlanModel>("plans")
          .findOneAndDelete({ _id: id }, { session });
        if (!plan) throw new NotFoundException("Investment plan not found");

        await this.auditService.audit(actor, "plans.delete", id, session);
        return { ...plan, isActive: false, updatedAt: now(), updatedBy: actor.id };
      }),
    );
  }
  async deactivate<T extends Row = Row>(
    a: Actor,
    name: "plans" | "traders",
    id: string,
  ) {
    return this.saveCatalog<T>(a, name, { active: false }, id);
  }
}
