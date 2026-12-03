import { z } from 'zod';
export class BulkCreditDto {
    static readonly schema = z.strictObject({
        userIds: z.array(z.string().uuid()).min(1).max(500),
        amount: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Enter a USD amount with at most two decimal places'),
        notify: z.boolean().default(true),
        // Optional email overrides (only used when notify is true)
        subject: z.string().trim().min(1).max(150).regex(/^[^\r\n]*$/, 'Subject must be a single line').optional(),
        message: z.string().trim().min(1).max(1000).optional(),
        from: z.string().trim().email().max(254).optional(),
    });
    declare userIds: string[];
    declare amount: string;
    declare notify: boolean;
    declare subject?: string;
    declare message?: string;
    declare from?: string;
}
