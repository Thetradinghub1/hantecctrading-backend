import type { BaseModel } from '../../../common/models/base.model';
import type { Asset } from '../../../common/utils/money.util';
/** Native MongoDB document; UUID string identifier. */
export interface WalletModel extends BaseModel {
    userId: string;
    asset: Asset;
    available: string;
    reserved: string;
    invested: string;
}
