import { z } from 'zod';
import { text } from '../../../common/validation/validation';
export class ConfirmRecoveryDto {
    static readonly schema = z.strictObject({ challengeToken: z.string().max(4096), answers: z.array(z.strictObject({ position: z.number().int().min(1).max(12), word: text(40) })).length(3) });
    declare challengeToken: string;
    declare answers: {
        position: number;
        word: string;
    }[];
}
