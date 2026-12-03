import type { BaseModel } from '../../../common/models/base.model';
import type { Asset } from '../../../common/utils/money.util';
/** Native MongoDB document; UUID string identifier. */
export interface DepositAddressModel extends BaseModel {
    asset: Asset;
    label: string;
    active: boolean;
    updatedBy: string;
}
