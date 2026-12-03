import type { TransactionModel } from '../models/transaction.model';

export type TransactionResponseDto = TransactionModel & {
    accountName: string | null;
    amountUSD: string;
};