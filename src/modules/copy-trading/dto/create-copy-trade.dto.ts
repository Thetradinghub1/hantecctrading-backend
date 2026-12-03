import { z } from 'zod';
import type { Asset } from '../../../common/utils/money.util';
import { amount, asset, id } from '../../../common/validation/validation';

export class CreateCopyTradeDto {
    static readonly schema = z.strictObject({ targetId: id, asset: asset.optional(), amount });
    declare targetId: string;
    declare asset?: Asset;
    declare amount: string;
}
