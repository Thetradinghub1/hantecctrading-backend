import { z } from 'zod';
import { id } from '../../../common/validation/validation';

const planId = z.string().trim().min(1).max(120);
const usdAmount = z.number().finite().positive().max(1000000000)
    .refine(value => /^\d+(\.\d{1,2})?$/.test(String(value)), { message: 'Amount must be USD with at most two decimal places' });

export class CreateInvestmentDto {
    static readonly schema = z.strictObject({ planId, amount: usdAmount });
    declare planId: string;
    declare amount: number;
}

export class CreateAdminInvestmentDto extends CreateInvestmentDto {
    static readonly schema = CreateInvestmentDto.schema.extend({ userId: id });
    declare userId: string;
}
