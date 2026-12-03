import { z } from 'zod';
import { amountUSD, text } from '../../../common/validation/validation';
import { cardBrands, type CardBrand } from '../models/card.model';

export class CreateCardDto {
    static readonly schema = z.strictObject({
        brand: z.enum(cardBrands),
        last4: z.string().regex(/^\d{4}$/),
        expMonth: z.number().int().min(1).max(12),
        expYear: z.number().int().min(2000).max(2100),
        holderName: text(60),
    });
    declare brand: CardBrand;
    declare last4: string;
    declare expMonth: number;
    declare expYear: number;
    declare holderName: string;
}

export class CardTopUpDto {
    static readonly schema = z.strictObject({ amountUSD });
    declare amountUSD: string;
}
