const kindLabels: Record<string, string> = {
    demo_deposit: 'Deposit',
    demo_withdrawal: 'Withdrawal',
    admin_balance_credit: 'AdminCredit',
    admin_balance_debit: 'AdminDebit',
};

export function transactionKindLabel(kind: string): string {
    return kindLabels[kind] ?? kind;
}