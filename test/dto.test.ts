import assert from 'node:assert/strict';
import test from 'node:test';
import { ListQueryDto } from '../src/common/pagination/dto/list-query.dto';
import { DtoValidationPipe } from '../src/common/validation/dto-validation.pipe';
import { RegisterDto } from '../src/modules/auth/dto/register.dto';
import { CreateWithdrawalDto } from '../src/modules/withdrawals/dto/create-withdrawal.dto';
import { SubmitDepositDto } from '../src/modules/deposits/dto/submit-deposit.dto';
import { CreateDepositDto } from '../src/modules/deposits/dto/create-deposit.dto';
import { CreateInvestmentPlanDto } from '../src/modules/investment-plans/dto/create-investment-plan.dto';
import { CreateInvestmentDto } from '../src/modules/investments/dto/create-investment.dto';
test('registration DTO rejects extra privilege fields and normalizes email', () => {
    const pipe = new DtoValidationPipe(RegisterDto);
    const input = { fullName: 'Demo User', email: ' DEMO@example.com ', password: 'long-test-password', confirmPassword: 'long-test-password' };
    const dto = pipe.transform(input);
    assert.ok(dto instanceof RegisterDto);
    assert.equal(dto.email, 'demo@example.com');
    assert.throws(() => pipe.transform({ ...input, role: 'admin' }));
});
test('deposit DTO rejects unsupported assets and numeric amounts', () => {
    const pipe = new DtoValidationPipe(CreateDepositDto);
    assert.equal(pipe.transform({ asset: 'BTC', amountUSD: '500.25' }).amountUSD, '500.25');
    assert.throws(() => pipe.transform({ asset: 'DOGE', amountUSD: '1' }));
    assert.throws(() => pipe.transform({ asset: 'BTC', amountUSD: 1 }));
    assert.throws(() => pipe.transform({ asset: 'BTC', amountUSD: '0' }));
    assert.throws(() => pipe.transform({ asset: 'BTC', amountUSD: '1.001' }));
    assert.throws(() => pipe.transform({ asset: 'BTC', amount: '1' }));
});
test('list query defaults to page one and rejects invalid pages', () => {
    const pipe = new DtoValidationPipe(ListQueryDto);
    assert.equal(pipe.transform({}).page, 1);
    assert.equal(pipe.transform({ page: '2' }).page, 2);
    assert.throws(() => pipe.transform({ page: '0' }));
});
test('plan DTO validates the new plan fields and limits', () => {
    const pipe = new DtoValidationPipe(CreateInvestmentPlanDto);
    const p = { name: 'Demo', durationDays: 7, roiPercent: 12, minAmountUSD: 100, maxAmountUSD: 1000, market: 'XAU', assets: ['XAU/USD'], ticker: 'xau/usd', side: 'BUY', isActive: true };
    const plan = pipe.transform(p);
    assert.ok(plan instanceof CreateInvestmentPlanDto);
    assert.equal(plan.ticker, 'XAU/USD');
    assert.equal(plan.roiPercent, 12);
    assert.throws(() => pipe.transform({ ...p, side: 'HOLD' }));
    assert.throws(() => pipe.transform({ ...p, market: 'CRYPTO' }));
    assert.throws(() => pipe.transform({ ...p, roiPercent: -1 }));
    assert.throws(() => pipe.transform({ ...p, roiPercent: 10001 }));
    assert.throws(() => pipe.transform({ ...p, roiPercent: 12.345 }));
    assert.throws(() => pipe.transform({ ...p, ticker: 'EUR USD' }));
    assert.throws(() => pipe.transform({ ...p, floatingProfit: -8.84 }));
    const missingSide: Record<string, unknown> = { ...p };
    delete missingSide.side;
    assert.throws(() => pipe.transform(missingSide));
    const missingTicker: Record<string, unknown> = { ...p };
    delete missingTicker.ticker;
    assert.throws(() => pipe.transform(missingTicker));
    assert.throws(() => pipe.transform({ ...p, minAmountUSD: 2000 }));
});

test('investment creation accepts only a plan ID and a USD amount', () => {
    const pipe = new DtoValidationPipe(CreateInvestmentDto);
    const result = pipe.transform({ planId: 'elite1', amount: 100 });
    assert.ok(result instanceof CreateInvestmentDto);
    assert.equal(result.planId, 'elite1');
    assert.equal(result.amount, 100);
    assert.throws(() => pipe.transform({ planId: 'elite1', amount: 100, asset: 'USDT' }));
    assert.throws(() => pipe.transform({ planId: 'elite1', amount: '100' }));
    assert.throws(() => pipe.transform({ planId: 'elite1', amount: 100.001 }));
});

test('deposit submission needs no reference', () => {
    const submit = new DtoValidationPipe(SubmitDepositDto);
    assert.ok(submit.transform({}) instanceof SubmitDepositDto);
    assert.throws(() => submit.transform({ demoReference: 'DEMO-TEST-001' }));
});

test('withdrawal accepts user-entered contact and destination text', () => {
    const pipe = new DtoValidationPipe(CreateWithdrawalDto);
    const input = {
        asset: 'BTC',
        amountUSD: '123.45',
        fullName: 'Test User',
        phoneNumber: '+234 (0) 800 555 0199 ext. 1234567890',
        network: 'Bitcoin Native',
        destination: 'wallet_abc:42/desk',
    };
    const result = pipe.transform(input);
    assert.equal(result.phoneNumber, input.phoneNumber);
    assert.equal(result.destination, input.destination);
    assert.equal(result.amountUSD, input.amountUSD);
    assert.equal(pipe.transform({ ...input, destination: 'DEMO-PAYOUT-001' }).destination, 'DEMO-PAYOUT-001');
    assert.throws(() => pipe.transform({ ...input, destination: ' ' }));
    assert.throws(() => pipe.transform({ ...input, phoneNumber: '' }));
    assert.throws(() => pipe.transform({ ...input, network: 'TRON (TRC20)' }));
    assert.throws(() => pipe.transform({ ...input, amountUSD: '0' }));
});
