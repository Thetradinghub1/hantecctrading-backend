import type { DepositModel } from '../models/deposit.model';

export type DepositResponseDto = DepositModel & {
    accountName: string | null;
};
