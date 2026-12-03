import type { BaseModel } from '../../../common/models/base.model';
/** Native MongoDB document; UUID string identifier. */
export interface AuditLogModel extends BaseModel {
    actorId: string;
    action: string;
    target: string;
}
