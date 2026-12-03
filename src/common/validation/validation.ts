import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { assets } from '../utils/money.util';
export const text = (n = 120) => z.string().trim().min(1).max(n);
export const email = z.string().trim().toLowerCase().email().max(254);
export const password = z.string().min(12).max(128);
export const asset = z.enum(assets);
export const amountUSD = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).refine(v => /[1-9]/.test(v), 'Amount must be positive');
export const amount = z.string().regex(/^\d{1,12}(\.\d{1,18})?$/);
export const id = z.uuid();
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
    const r = schema.safeParse(value);
    if (!r.success)
        throw new BadRequestException(r.error.issues.map(x => `${x.path.join('.')}: ${x.message}`));
    return r.data;
}
export function page(v: unknown) { return parse(z.coerce.number().int().min(1).max(10000), v === undefined ? 1 : v); }
export const status = (s?: string) => s ? parse(text(32), s) : undefined;
