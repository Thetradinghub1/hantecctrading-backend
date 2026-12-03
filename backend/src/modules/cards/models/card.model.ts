import type { BaseModel } from '../../../common/models/base.model';

export const cardBrands = ['Visa', 'Mastercard', 'Amex', 'Discover', 'Other'] as const;
export type CardBrand = typeof cardBrands[number];

/**
 * Demo card record. Only display details are kept: the full card number and the CVV
 * are never sent to the server or stored.
 */
export interface CardModel extends BaseModel {
    userId: string;
    brand: CardBrand;
    last4: string;
    expMonth: number;
    expYear: number;
    holderName: string;
    isDefault: boolean;
}
