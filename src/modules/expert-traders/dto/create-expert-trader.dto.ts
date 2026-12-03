import { z } from 'zod';
import { text } from '../../../common/validation/validation';
import { traderRiskLevels, type TraderRisk } from '../models/expert-trader.model';

export class CreateExpertTraderDto {
    static readonly schema = z.strictObject({
        name: text(),
        description: text(1000),
        specialization: text(),
        active: z.boolean(),
        tradeStyle: text().optional().meta({ example: 'Trend following' }),
        percentageChange: z.number().optional().meta({ description: 'Simulated percentage change. A value of 18.5 means 18.5%.', example: 18.5 }),
        winRate: z.number().min(0).max(100).optional().meta({ description: 'Simulated win percentage from 0 to 100.', example: 71 }),
        risk: z.enum(traderRiskLevels).optional().meta({ example: 'low' }),
    });
    declare name: string;
    declare description: string;
    declare specialization: string;
    declare active: boolean;
    declare tradeStyle?: string;
    declare percentageChange?: number;
    declare winRate?: number;
    declare risk?: TraderRisk;
}
