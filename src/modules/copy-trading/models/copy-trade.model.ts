import type { BaseModel, Row } from '../../../common/models/base.model';
import type { Asset } from '../../../common/utils/money.util';
/** Native MongoDB document; UUID string identifier. */
export interface CopyTradeModel extends BaseModel {
    userId: string;
    targetId: string;
    targetName: string;
    targetSnapshot: Row;
    asset: Asset;
    amount: string;
    status: 'active' | 'closed';
    closedAt?: Date;
    mode: 'simulation';
    /** Wallets that funded this copy trade (atomic units). Absent on older records, which used a single wallet. */
    funding?: { asset: Asset; units: string }[];
}
