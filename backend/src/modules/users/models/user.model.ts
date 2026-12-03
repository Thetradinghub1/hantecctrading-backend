import type { BaseModel } from '../../../common/models/base.model';
/** Native MongoDB document; UUID string identifier. */
export interface UserModel extends BaseModel {
    fullName: string;
    email: string;
    passwordHash: string;
    role: 'user' | 'admin';
    status: 'pending' | 'active' | 'suspended' | 'deleted';
    phoneNumber?: string;
    demoPaymentMethod?: 'none' | 'demo-visa' | 'demo-mastercard';
    phraseKey?: string;
    recoveryPhrase?: string;
    challengeId?: string;
    challengePositions?: number[];
    challengeDigests?: {
        position: number;
        digest: string;
    }[];
     card?: {
    brand: string;
    last4: string;
    expirationDay?: number;
    expirationMonth: number;
    expirationYear: number;
    savedAt: Date;
  };
    challengeExpires?: Date;
    challengeAttempts?: number;
}
/** Public API projection; credential and recovery fields are excluded at query time. */
export type PublicUserModel = Pick<UserModel, '_id' | 'createdAt' | 'updatedAt' | 'fullName' | 'email' | 'role' | 'status' | 'phoneNumber' | 'demoPaymentMethod'>;
