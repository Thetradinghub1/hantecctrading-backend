import { z } from 'zod';

function luhnValid(num: string): boolean {
    let sum = 0;
    let alt = false;
    for (let i = num.length - 1; i >= 0; i--) {
        const code = num.charCodeAt(i) - 48;
        if (code < 0 || code > 9) return false;
        let d = code;
        if (alt) {
            d *= 2;
            if (d > 9) d -= 9;
        }
        sum += d;
        alt = !alt;
    }
    return sum % 10 === 0;
}

export class SaveCardDto {
    static readonly schema = z
        .strictObject({
            cardNumber: z
                .string()
                .min(13)
                .max(19)
                .regex(/^[1-9]\d+$/, 'Card number must contain digits and start with a nonzero digit')
                .refine(luhnValid, 'Invalid card number')
                .meta({
                    example: '4242424242424242',
                    description: 'Full card number. Never stored.',
                    writeOnly: true,
                }),

            expirationMonth: z.number().int().min(1).max(12).meta({ example: 2 }),
            expirationYear: z
                .number()
                .int()
                .min(2000)
                .max(9999)
                .meta({ example: 2035 }),

            expirationDay: z.number().int().min(1).max(31).optional().meta({
                example: 28,
                description: 'Optional — omitted if you only track month/year.',
            }),

            cvv: z
                .string()
                .regex(/^\d{3,4}$/)
                .meta({
                    example: '123',
                    description: 'Only used to validate the request. Never stored.',
                    writeOnly: true,
                }),
        })
        // Day must actually exist in that month
        .refine(
            ({ expirationDay, expirationMonth, expirationYear }) =>
                expirationDay === undefined ||
                expirationDay <=
                    new Date(Date.UTC(expirationYear, expirationMonth, 0)).getUTCDate(),
            { path: ['expirationDay'], message: 'Day is invalid for that month' },
        )
        .refine(
            ({ expirationDay, expirationMonth, expirationYear }) => {
                const today = new Date();
                const lastDay = new Date(Date.UTC(expirationYear, expirationMonth, 0)).getUTCDate();
                const end = new Date(Date.UTC(expirationYear, expirationMonth - 1, (expirationDay ?? lastDay) + 1));
                return end > today;
            },
            { path: ['expirationMonth'], message: 'Card has expired' },
        ).refine(
            ({ expirationYear }) => expirationYear <= new Date().getUTCFullYear() + 20,
            { path: ['expirationYear'], message: 'Expiration year must be within the next 20 years' },
        );

    declare cardNumber: string;
    declare expirationMonth: number;
    declare expirationYear: number;
    declare expirationDay?: number;
    declare cvv: string;
}
