import { z } from 'zod';
import { text } from '../../../common/validation/validation';
export class RejectDepositDto {
    static readonly schema = z.strictObject({ reason: text(400) });
    declare reason: string;
}
