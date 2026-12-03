import type { Row } from '../../../common/models/base.model';
/** Native MongoDB document; UUID string identifier. */
export interface SessionModel extends Row {
    userId: string;
    hash: string;
    expiresAt: Date;
}
