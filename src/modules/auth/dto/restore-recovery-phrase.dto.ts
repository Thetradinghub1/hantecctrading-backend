import { z } from 'zod';
import { normalizePhrase } from '../../../common/utils/crypto.util';

export class RestoreRecoveryPhraseDto {
    static readonly schema = z.strictObject({
        phrase: z.string().max(600).refine(phrase => normalizePhrase(phrase).split(' ').length === 12, 'Enter all 12 recovery words'),
    });
    declare phrase: string;
}
