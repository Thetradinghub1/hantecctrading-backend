import { z } from 'zod';
import { email } from '../../../common/validation/validation';
export class LoginDto {
    static readonly schema = z.strictObject({ email, password: z.string().min(1).max(128) });
    declare email: string;
    declare password: string;
}
