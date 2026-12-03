import type { BaseModel } from '../../../common/models/base.model';
import type { Asset } from '../../../common/utils/money.util';
/** Native MongoDB document; UUID string identifier. */
export interface WithdrawalModel extends BaseModel {
    userId: string;
    asset: Asset;
    amount: string; // native asset units, preserved for existing ledger operations
    amountUSD?: string; // requested USD, absent in historical v1.1 records
    fullName: string;
    phoneNumber: string;
    destination: string;
    network: string;
    status: 'pending' | 'approved' | 'rejected';
    /** Wallets reserved for this withdrawal (atomic units). Absent on older records, which used `asset` and `amount`. */
    funding?: { asset: Asset; units: string }[];
    reviewedBy?: string;
    reviewedAt?: Date;
    reason?: string;
    mode: 'simulation';
}