import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Actor } from '../../../common/interfaces/actor.interface';
import { display, formatUsd, parseUsdCents, unitsFromUsd } from '../../../common/utils/money.util';
import { newRow, now } from '../../../common/utils/record.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import type { DepositModel } from '../../deposits/models/deposit.model';
import { DepositEventsService } from '../../deposits/services/deposit-events.service';
import { WalletsService } from '../../wallets/services/wallets.service';
import type { CardTopUpDto, CreateCardDto } from '../dto/card.dto';
import type { CardModel } from '../models/card.model';

const maxCards = 5;
const minTopUpCents = 1_000n; // $10.00
const maxTopUpCents = 1_000_000n; // $10,000.00

// A card is valid through the end of its expiry month.
const isExpired = (month: number, year: number) => {
    const today = new Date();
    return year * 12 + month - 1 < today.getUTCFullYear() * 12 + today.getUTCMonth();
};

const publicCard = ({ userId: _userId, ...card }: CardModel) => card;

@Injectable()
export class CardsService {
    constructor(
        private readonly db: DatabaseService,
        private readonly wallets: WalletsService,
        private readonly events: DepositEventsService,
    ) { }

    async list(a: Actor) {
        const rows = await this.db.c<CardModel>('cards').find({ userId: a.id }).sort({ createdAt: 1 }).toArray();
        return rows.map(publicCard);
    }

    async add(a: Actor, p: CreateCardDto) {
        if (isExpired(p.expMonth, p.expYear)) throw new BadRequestException('This card has expired');
        const count = await this.db.c<CardModel>('cards').countDocuments({ userId: a.id });
        if (count >= maxCards) throw new ConflictException(`You can save up to ${maxCards} cards`);
        const card: CardModel = newRow({
            userId: a.id,
            brand: p.brand,
            last4: p.last4,
            expMonth: p.expMonth,
            expYear: p.expYear,
            holderName: p.holderName,
            isDefault: count === 0,
        });
        await this.db.c<CardModel>('cards').insertOne(card);
        return publicCard(card);
    }

    async remove(a: Actor, id: string) {
        const removed = await this.db.c<CardModel>('cards').findOneAndDelete({ _id: id, userId: a.id });
        if (!removed) throw new NotFoundException('Card not found');
        if (removed.isDefault) {
            // Hand the default to the oldest remaining card.
            const [next] = await this.db.c<CardModel>('cards').find({ userId: a.id }).sort({ createdAt: 1 }).limit(1).toArray();
            if (next) await this.db.c<CardModel>('cards').updateOne({ _id: next._id }, { $set: { isDefault: true } });
        }
        return { ok: true };
    }

    async setDefault(a: Actor, id: string) {
        const card = await this.db.c<CardModel>('cards').findOne({ _id: id, userId: a.id });
        if (!card) throw new NotFoundException('Card not found');
        await this.db.c<CardModel>('cards').updateMany({ userId: a.id }, { $set: { isDefault: false } });
        await this.db.c<CardModel>('cards').updateOne({ _id: id, userId: a.id }, { $set: { isDefault: true } });
        return { ok: true };
    }

    /** Demo top-up: nothing is charged. It credits the virtual USD balance and logs an approved deposit. */
    async topUp(a: Actor, id: string, p: CardTopUpDto) {
        const card = await this.db.c<CardModel>('cards').findOne({ _id: id, userId: a.id });
        if (!card) throw new NotFoundException('Card not found');
        if (isExpired(card.expMonth, card.expYear)) throw new BadRequestException('This card has expired');
        const cents = parseUsdCents(p.amountUSD);
        if (cents < minTopUpCents || cents > maxTopUpCents)
            throw new BadRequestException('Enter an amount between $10.00 and $10,000.00');
        const units = unitsFromUsd(cents, 'USDT');
        const deposit: DepositModel = newRow({
            userId: a.id,
            asset: 'USDT' as const,
            amount: display(units, 'USDT'),
            amountUSD: formatUsd(cents),
            label: `${card.brand} •••• ${card.last4}`,
            network: 'Card (demo)',
            status: 'approved' as const,
            demoReference: `card:${randomUUID()}`,
            reviewedBy: 'system:card',
            reviewedAt: now(),
            mode: 'simulation' as const,
        });
        await this.db.tx(async (s) => {
            await this.db.c<DepositModel>('deposits').insertOne(deposit, { session: s });
            await this.wallets.changeWallet(s, a.id, 'USDT', { available: units }, `card_topup:${deposit._id}`, 'demo_deposit', deposit._id, units);
        });
        // Refreshes the balance and deposit history on every open screen through the deposit stream.
        await this.events.publish(a.id);
        return { id: deposit._id, amountUSD: deposit.amountUSD, status: deposit.status, label: deposit.label };
    }
}
