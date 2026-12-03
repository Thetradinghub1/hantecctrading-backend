import assert from 'node:assert/strict';
import test from 'node:test';
import { emailTemplate } from '../src/infrastructure/mail/mail.template';
test('email template escapes HTML and provides text alternative', () => {
    const result = emailTemplate('<unsafe>', ['A & B'], { label: 'Open', url: 'https://example.com/?a=1&b=2' });
    assert.ok(result.html.includes('&lt;unsafe&gt;'));
    assert.ok(result.html.includes('A &amp; B'));
    assert.ok(result.html.includes('a=1&amp;b=2'));
    assert.ok(result.text.includes('A & B'));
});
