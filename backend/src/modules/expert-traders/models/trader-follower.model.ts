import type { BaseModel } from '../../../common/models/base.model';
export interface TraderFollowerModel extends BaseModel {
    userId: string;
    traderId: string;
}
