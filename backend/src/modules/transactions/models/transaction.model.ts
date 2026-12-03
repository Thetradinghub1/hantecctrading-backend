import type { BaseModel } from '../../../common/models/base.model';
import type { Asset } from '../../../common/utils/money.util';
/** Native MongoDB document; UUID string identifier. */
export interface TransactionModel extends BaseModel {
    userId: string;
    asset: Asset;
    amount: string;
    kind: string;
    reference: string;
    operation: string;
    delta: Record<string, string>;
    status: 'pending' | 'completed' | 'rejected';
    mode: 'simulation';
}
