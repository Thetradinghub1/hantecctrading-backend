import { Injectable } from "@nestjs/common";
import type { Filter } from "mongodb";
import type { Actor } from "../../../common/interfaces/actor.interface";
import type { Row } from "../../../common/models/base.model";
import { RecordsService } from "../../../infrastructure/database/records.service";
import { CatalogService } from "../../catalog/services/catalog.service";
import type { CreateInvestmentPlanDto } from "../dto/create-investment-plan.dto";
import type { InvestmentPlanModel } from "../models/investment-plan.model";
@Injectable()
export class InvestmentPlansService {
  constructor(
    private readonly records: RecordsService,
    private readonly catalogService: CatalogService,
  ) {}
  list(
    a: Actor,
    page: number,
    status?: string,
    search?: string,
    admin = false,
  ) {
    return this.records.list<InvestmentPlanModel>(
      a,
      "plans",
      page,
      status,
      search,
      admin,
    );
  }
  get(id: string, filter: Filter<Row> = {}) {
    return this.records.get<InvestmentPlanModel>("plans", id, filter);
  }
  catalog(page: number) {
    return this.catalogService.catalog("plans", page);
  }
  saveCatalog(a: Actor, p: CreateInvestmentPlanDto, id?: string) {
    return this.catalogService.saveCatalog(a, "plans", p, id);
  }
  deletePlan(actor: Actor, id: string) {
    return this.catalogService.deletePlan(actor, id);
  }
}
