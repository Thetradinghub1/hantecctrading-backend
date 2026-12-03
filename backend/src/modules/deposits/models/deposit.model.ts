import type { BaseModel } from '../../../common/models/base.model';
import type { Asset } from '../../../common/utils/money.util';
/** Native MongoDB document; UUID string identifier. */
export interface DepositModel extends BaseModel {
    userId: string;
    asset: Asset;
    amount: string; // native asset units, preserved for existing ledger operations
    amountUSD?: string; // requested USD, absent in historical v1.1 records
    label: string;
    network: string;
    status: 'draft' | 'pending' | 'approved' | 'rejected';
    demoReference?: string;
    reviewedBy?: string;
    reviewedAt?: Date;
    reason?: string;
    mode: 'simulation';
}
