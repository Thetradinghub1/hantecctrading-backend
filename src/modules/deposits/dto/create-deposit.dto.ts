import { z } from 'zod';
import type { Asset } from '../../../common/utils/money.util';
import { amountUSD, asset } from '../../../common/validation/validation';
export class CreateDepositDto {
    static readonly schema = z.strictObject({ asset, amountUSD });
    declare asset: Asset;
    declare amountUSD: string;
}
