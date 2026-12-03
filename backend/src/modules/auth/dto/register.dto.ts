import { z } from 'zod';
import { email, password, text } from '../../../common/validation/validation';
export class RegisterDto {
    static readonly schema = z.strictObject({ fullName: text(), email, password, confirmPassword: password });
    declare fullName: string;
    declare email: string;
    declare password: string;
    declare confirmPassword: string;
}
