import { z } from 'zod';
export class UpdateUserBalanceDto {
    static readonly schema = z.strictObject({
        balance: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Enter a USD amount with at most two decimal places'),
    });
    declare balance: string;
}
