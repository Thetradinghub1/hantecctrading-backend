import { z } from 'zod';
import { password } from '../../../common/validation/validation';
export class ChangePasswordDto {
    static readonly schema = z.strictObject({ currentPassword: z.string().min(1).max(128), password, confirmPassword: password });
    declare currentPassword: string;
    declare password: string;
    declare confirmPassword: string;
}
