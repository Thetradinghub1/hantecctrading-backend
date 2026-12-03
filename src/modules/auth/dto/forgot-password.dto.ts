import { z } from 'zod';
import { email } from '../../../common/validation/validation';
export class ForgotPasswordDto {
    static readonly schema = z.strictObject({ email });
    declare email: string;
}
