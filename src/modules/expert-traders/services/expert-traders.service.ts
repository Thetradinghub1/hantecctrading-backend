import { Injectable } from "@nestjs/common";
import type { Filter } from "mongodb";
import type { Actor } from "../../../common/interfaces/actor.interface";
import type { Row } from "../../../common/models/base.model";
import { newRow } from "../../../common/utils/record.util";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { RecordsService } from "../../../infrastructure/database/records.service";
import { CatalogService } from "../../catalog/services/catalog.service";
import type { CreateExpertTraderDto } from "../dto/create-expert-trader.dto";
import type { ExpertTraderModel } from "../models/expert-trader.model";
import type { TraderFollowerModel } from "../models/trader-follower.model";
@Injectable()
export class ExpertTradersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly records: RecordsService,
    private readonly catalogService: CatalogService,
  ) {}
  async follow(a: Actor, id: string) {
    await this.records.get("traders", id, { active: true });
    try {
      await this.db
        .c("followers")
        .updateOne(
          { userId: a.id, traderId: id },
          { $setOnInsert: newRow({ userId: a.id, traderId: id }) },
          { upsert: true },
        );
    } catch (e: any) {
      if (e.code !== 11000) throw e;
    }
    return { ok: true };
  }
  async unfollow(a: Actor, id: string) {
    await this.db.c("followers").deleteOne({ userId: a.id, traderId: id });
    return { ok: true };
  }
  async list(
    a: Actor,
    page: number,
    status?: string,
    search?: string,
    admin = false,
  ) {
    const result = await this.records.list<ExpertTraderModel>(
      a,
      "traders",
      page,
      status,
      search,
      admin,
    );
    return this.presentPage(result);
  }

  async get(id: string, filter: Filter<Row> = {}) {
    const trader = await this.records.get<ExpertTraderModel>("traders", id, filter);
    return this.present(trader, await this.countCopiers([id]));
  }

  async catalog(page: number) {
    const result = await this.catalogService.catalog<ExpertTraderModel>("traders", page);
    return this.presentPage(result);
  }

  async saveCatalog(a: Actor, p: CreateExpertTraderDto, id?: string) {
    const counts = await this.countCopiers(id ? [id] : []);
    const trader = await this.catalogService.saveCatalog<ExpertTraderModel>(a, "traders", p, id);
    return this.present(trader, counts);
  }

  async deactivate(a: Actor, id: string) {
    const counts = await this.countCopiers([id]);
    const trader = await this.catalogService.deactivate<ExpertTraderModel>(a, "traders", id);
    return this.present(trader, counts);
  }

  private async presentPage<T extends { data: ExpertTraderModel[] }>(page: T) {
    const counts = await this.countCopiers(page.data.map(trader => trader._id));
    return { ...page, data: page.data.map(trader => this.present(trader, counts)) };
  }

  private present(trader: ExpertTraderModel, counts: ReadonlyMap<string, number>) {
    return {
      ...trader,
      tradeStyle: trader.tradeStyle ?? null,
      percentageChange: trader.percentageChange ?? null,
      winRate: trader.winRate ?? null,
      copiers: counts.get(trader._id) ?? 0,
      risk: trader.risk ?? null,
    };
  }

  private async countCopiers(traderIds: string[]) {
    if (traderIds.length === 0) return new Map<string, number>();
    // The Follow button writes to the followers collection. Count distinct
    // followers there rather than copy-trading allocations in the copies collection.
    const counts = await this.db.c<TraderFollowerModel>("followers")
      .aggregate<{ _id: string; copiers: number }>([
        { $match: { traderId: { $in: traderIds } } },
        { $group: { _id: { trader: "$traderId", user: "$userId" } } },
        { $group: { _id: "$_id.trader", copiers: { $sum: 1 } } },
      ]).toArray();
    return new Map(counts.map(row => [row._id, row.copiers]));
  }

  following(a: Actor, page: number) {
    return this.records.list<TraderFollowerModel>(a, "followers", page);
  }
}
