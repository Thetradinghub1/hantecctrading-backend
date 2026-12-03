import { z } from 'zod';
export class UpdateUserStatusDto {
    static readonly schema = z.strictObject({ status: z.enum(['active', 'suspended']) });
    declare status: 'active' | 'suspended';
}
