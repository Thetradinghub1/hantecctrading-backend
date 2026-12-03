import { z } from 'zod';
import { email, password } from '../../../common/validation/validation';
export class RecoverAccountDto {
    static readonly schema = z.strictObject({ email, phrase: z.string().min(12).max(600), password, confirmPassword: password });
    declare email: string;
    declare phrase: string;
    declare password: string;
    declare confirmPassword: string;
}
