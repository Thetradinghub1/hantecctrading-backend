import type { BaseModel } from '../../../common/models/base.model';
export interface PasswordResetModel extends BaseModel {
    userId: string;
    passwordVersion: string;
    expiresAt: Date;
}
