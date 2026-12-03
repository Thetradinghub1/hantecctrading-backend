import type { BaseModel } from '../../../common/models/base.model';
export const traderRiskLevels = ['low', 'medium', 'high'] as const;
export type TraderRisk = typeof traderRiskLevels[number];

/** Native MongoDB document; UUID string identifier. */
export interface ExpertTraderModel extends BaseModel {
    name: string;
    description: string;
    specialization: string;
    tradeStyle?: string;
    percentageChange?: number;
    winRate?: number;
    risk?: TraderRisk;
    active: boolean;
    updatedBy: string;
    mode: 'simulation';
}
