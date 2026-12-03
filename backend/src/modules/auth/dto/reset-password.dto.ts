import { z } from 'zod';
import { password } from '../../../common/validation/validation';
export class ResetPasswordDto {
    static readonly schema = z.strictObject({ token: z.string().regex(/^[a-f0-9]{64}$/), password, confirmPassword: password });
    declare token: string;
    declare password: string;
    declare confirmPassword: string;
}
