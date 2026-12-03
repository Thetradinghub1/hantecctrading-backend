import { z } from 'zod';
export class BulkMessageDto {
    static readonly schema = z.strictObject({
        // true = every eligible user (role "user", not suspended or deleted)
        all: z.boolean().default(false),
        userIds: z.array(z.string().uuid()).max(500).default([]),
        subject: z.string().trim().min(1).max(150).regex(/^[^\r\n]*$/, 'Subject must be a single line'),
        message: z.string().trim().min(1).max(2000),
        from: z.string().trim().email().max(254).optional(),
    }).refine(b => b.all || b.userIds.length > 0, { message: 'Choose at least one user or send to all' });
    declare all: boolean;
    declare userIds: string[];
    declare subject: string;
    declare message: string;
    declare from?: string;
}
