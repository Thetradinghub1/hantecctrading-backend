require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { NestFactory } = require('@nestjs/core');
const { SwaggerModule, DocumentBuilder } = require('@nestjs/swagger');
const { AppModule } = require('../dist/app.module');

test('Nest module dependency wiring and Swagger contract', async () => {
  // Clients are constructed lazily. Do not call database.init or Redis.init.
  Object.assign(process.env, {
    MONGODB_URI: 'mongodb://127.0.0.1:27017/trade_lab_test',
    MONGODB_DB: 'trade_lab_test', REDIS_URL: 'redis://127.0.0.1:6379',
    JWT_SECRET: 'a'.repeat(64), RECOVERY_SECRET: 'b'.repeat(64),
  });
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  try {
    app.setGlobalPrefix('api/v1');
    await app.init();
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Contract test').setVersion('1').build());
    const expected = require('./expected-routes.json');
    const actual = Object.entries(doc.paths).flatMap(([path, methods]) => Object.keys(methods).filter(method => ['get','post','patch','delete'].includes(method)).map(method => `${method.toUpperCase()} ${path}`)).sort();
    assert.deepEqual(actual, expected);
    const deleteUser = doc.paths['/api/v1/admin/users/{id}'].delete;
    assert.deepEqual(deleteUser.security, [{ lab_access: [] }]);
    assert.ok(deleteUser.responses['204']);
    assert.ok(doc.paths['/api/v1/auth/register'].post.requestBody);
    const phrase = doc.paths['/api/v1/auth/recovery-phrase'].get;
    assert.deepEqual(phrase.security, [{ lab_access: [] }]);
    assert.equal(phrase.responses['200'].content['application/json'].schema.properties.recoveryPhrase.maxItems, 12);
    const submit = doc.paths['/api/v1/withdrawals'].post;
    const schema = submit.requestBody.content['application/json'].schema;
    assert.deepEqual(schema.required, ['asset', 'amountUSD', 'fullName', 'phoneNumber', 'network', 'destination']);
    assert.equal(schema.properties.destination.pattern, undefined);
    assert.equal(schema.properties.phoneNumber.maxLength, undefined);
    assert.deepEqual(submit.security, [{ lab_access: [] }]);
    assert.ok(submit.responses['415']);
    const created = submit.responses['201'].content['application/json'].schema;
    assert.ok(created.required.includes('status'));
    assert.ok(created.properties.status.enum.includes('pending'));
    assert.equal(doc.paths['/api/v1/withdrawals/confirm'], undefined);
    for (const path of ['/api/v1/deposits/events', '/api/v1/admin/deposits/events']) {
      const stream = doc.paths[path].get;
      assert.deepEqual(stream.security, [{ lab_access: [] }]);
      assert.ok(stream.responses['200'].content['text/event-stream']);
    }
    assert.ok(doc.paths['/api/v1/users/me/card'].post.requestBody);
    const trader = doc.paths['/api/v1/admin/expert-traders'].post;
    const traderInput = trader.requestBody.content['application/json'].schema.properties;
    assert.deepEqual(traderInput.risk.enum, ['low', 'medium', 'high']);
    assert.equal(traderInput.winRate.maximum, 100);
    assert.equal(traderInput.copiers, undefined);
    const catalogue = doc.paths['/api/v1/expert-traders'].get.responses['200'].content['application/json'].schema;
    assert.equal(catalogue.properties.data.items.properties.copiers.type, 'integer');
    assert.ok(doc.paths['/api/v1/admin/investment-plans'].post.requestBody);
    const openInvestment = doc.paths['/api/v1/admin/investments'].post;
    assert.deepEqual(openInvestment.security, [{ lab_access: [] }]);
    assert.deepEqual(openInvestment.requestBody.content['application/json'].schema.required, ['targetId', 'asset', 'amount', 'userId']);
    assert.ok(openInvestment.responses['201']);
    const deletePlan = doc.paths['/api/v1/admin/investment-plans/{id}'].delete;
    assert.deepEqual(deletePlan.security, [{ lab_access: [] }]);
    assert.equal(deletePlan.summary, 'Permanently delete an investment plan');
    assert.ok(deletePlan.responses['404']);
    assert.ok(doc.paths['/api/v1/transactions'].get.parameters.some(p => p.name === 'page'));
  } finally { await app.close(); }
});
