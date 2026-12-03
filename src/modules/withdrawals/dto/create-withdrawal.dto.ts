import { z } from 'zod';
import { networks, type Asset } from '../../../common/utils/money.util';
import { amountUSD, asset, text } from '../../../common/validation/validation';
export class CreateWithdrawalDto {
    static readonly schema = z.strictObject({
        asset,
        amountUSD,
        fullName: text(),
        phoneNumber: z.string().trim().min(1).meta({ example: '+234 (0) 800 555 0199 ext. 12' }),
        network: z.enum([networks.BTC, networks.ETH, networks.USDT]),
        destination: z.string().trim().min(1).meta({
            description: 'The payout address or destination ID supplied by the user.',
            example: 'wallet_12345',
        }),
    }).refine(input => input.network === networks[input.asset], {
        path: ['network'],
        message: 'Network must match cryptocurrency',
    });
    declare asset: Asset;
    declare amountUSD: string;
    declare fullName: string;
    declare phoneNumber: string;
    declare network: typeof networks[Asset];
    declare destination: string;
}
