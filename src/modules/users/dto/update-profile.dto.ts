import { z } from 'zod';
import { text } from '../../../common/validation/validation';
export class UpdateProfileDto {
    static readonly schema = z.strictObject({ fullName: text(), phoneNumber: z.string().trim().max(30).optional(), demoPaymentMethod: z.enum(['none', 'demo-visa', 'demo-mastercard']).optional() });
    declare fullName: string;
    declare phoneNumber?: string;
    declare demoPaymentMethod?: 'none' | 'demo-visa' | 'demo-mastercard';
}
