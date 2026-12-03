import { z } from 'zod';
import { text } from '../../validation/validation';
export class ListQueryDto {
    static readonly schema = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), status: text(32).optional(), search: text(80).optional() });
    declare page: number;
    declare status?: string;
    declare search?: string;
}
