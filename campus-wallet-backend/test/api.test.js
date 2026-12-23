/**
 * Integration tests against a real PostgreSQL database.
 *
 * DROPS EVERY TABLE in the target database, so it only ever uses TEST_DB_NAME
 * (default: campus_wallet_test), which must exist and end in "_test".
 */
require('dotenv').config({ quiet: true });

const DB_NAME = process.env.TEST_DB_NAME || 'campus_wallet_test';
if (!DB_NAME.endsWith('_test')) throw new Error('TEST_DB_NAME must end in "_test"');
process.env.DATABASE_URL = ''; // never fall through to a configured real database
process.env.DB_NAME = DB_NAME;
process.env.DB_HOST ||= 'localhost';
process.env.DB_USER ||= 'postgres';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
delete process.env.JWT_EXPIRE; // docker-compose and Render don't set it
delete process.env.ALLOW_SELF_TOPUP;

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const sequelize = require('../src/config/database');
const { User, Wallet, Merchant, Transaction, PlatformAccount } = require('../src/models');

let server, base, alice, bob, shop, admin;

const call = async (method, path, { as, body } = {}) => {
    const res = await fetch(base + path, {
        method,
        signal: AbortSignal.timeout(10000),
        headers: {
            'content-type': 'application/json',
            ...(as && { authorization: `Bearer ${jwt.sign({ id: as.id }, 'test-secret')}` })
        },
        body: body && JSON.stringify(body)
    });
    return { status: res.status, ...(await res.json()) };
};
const send = (as, receiverStudentId, amount) =>
    call('POST', '/api/transactions/send', { as, body: { receiverStudentId, amount } });
const charge = (studentId, amount, pin = '1234') =>
    call('POST', '/api/merchants/process-payment', { as: shop, body: { studentId, amount, pin } });
const balance = async (user) =>
    Number((await Wallet.findOne({ where: { userId: user.id } })).balance);

const makeUser = async (studentId, role, funds) => {
    const user = await User.create({
        studentId, role, name: studentId, email: `${studentId}@x.com`.toLowerCase(), phone: '080', pin: '1234'
    });
    await Wallet.create({ userId: user.id, balance: funds });
    return user;
};

before(async () => {
    await sequelize.sync({ force: true });
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
    await sequelize.truncate({ cascade: true });
    alice = await makeUser('ALICE', 'student', 10000);
    bob = await makeUser('BOB', 'student', 10000);
    shop = await makeUser('SHOP', 'merchant', 0);
    admin = await makeUser('ADMIN', 'admin', 0);
    await Merchant.create({ userId: shop.id, businessName: 'Shop', commissionRate: 1.5 });
});

after(async () => {
    server.closeAllConnections();
    server.close();
    await sequelize.close();
});

test('login works without JWT_EXPIRE and returns a usable token', async () => {
    const res = await call('POST', '/api/auth/login', { body: { studentId: 'alice', pin: '1234' } });
    assert.equal(res.status, 200);
    assert.ok(jwt.verify(res.token, 'test-secret').exp);
    assert.equal(res.user.pin, undefined);
});

test('login is throttled per account after 10 wrong PINs', async () => {
    await makeUser('VICTIM', 'student', 0);
    const statuses = [];
    for (let i = 0; i < 11; i++) {
        statuses.push((await call('POST', '/api/auth/login', { body: { studentId: 'VICTIM', pin: '0000' } })).status);
    }
    assert.deepEqual(statuses, [...Array(10).fill(401), 429]);
});

const signup = (extra) => call('POST', '/api/auth/register', {
    body: { studentId: 'new1', name: 'New', email: 'new@x.com', phone: '080', pin: '4321', ...extra }
});

test('nobody can register themselves as an admin', async () => {
    assert.equal((await signup({ role: 'admin' })).status, 400);
    assert.equal(await User.count({ where: { role: 'admin' } }), 1);
});

test('students register normally; duplicate IDs are caught in any case', async () => {
    assert.equal((await signup()).status, 201);
    assert.equal((await signup({ email: 'other@x.com' })).message, 'User with this ID already exists');
    assert.equal((await signup({ studentId: 'new2', email: 'y@x.com', pin: 'abcd' })).status, 400);
});

test('self-registered merchants get no access until an admin activates them', async () => {
    assert.equal((await signup({ role: 'merchant' })).status, 400); // no business name
    const res = await signup({ role: 'merchant', businessName: 'Kiosk' });
    assert.equal(res.status, 201);
    assert.equal(res.token, undefined);
    const login = () => call('POST', '/api/auth/login', { body: { studentId: 'NEW1', pin: '4321' } });
    assert.equal((await login()).status, 403);
    await call('PUT', `/api/admin/users/${res.user.id}/status`, { as: admin, body: { status: 'active' } });
    assert.equal((await login()).status, 200);
});

test('change-pin rejects anything but 4 digits', async () => {
    const change = (newPin) => call('PUT', '/api/auth/change-pin', { as: alice, body: { currentPin: '1234', newPin } });
    assert.equal((await change('')).status, 400);
    assert.equal((await change('5678')).status, 200);
});

test('a transfer moves the exact amount', async () => {
    const res = await send(alice, 'BOB', 100.1);
    assert.equal(res.status, 200);
    assert.equal(await balance(alice), 9899.9);
    assert.equal(await balance(bob), 10100.1);
});

test('rejected transfers move nothing and do not leak connections', async () => {
    // The pool holds 10 connections, so a leak here would hang the final request
    for (let i = 0; i < 12; i++) assert.equal((await send(alice, 'NOBODY', 100)).status, 404);
    for (let i = 0; i < 12; i++) assert.equal((await send(alice, 'ALICE', 100)).status, 400);
    assert.equal((await send(alice, 'BOB', 10001)).status, 400);
    assert.equal((await send(alice, 'BOB', 10.005)).status, 400);
    assert.equal(await balance(alice), 10000);
});

test('opposite concurrent transfers do not deadlock, and money is conserved', async () => {
    const results = await Promise.all(Array.from({ length: 40 }, (_, i) =>
        i % 2 ? send(alice, 'BOB', 10) : send(bob, 'ALICE', 10)));
    assert.deepEqual([...new Set(results.map(r => r.status))], [200]);
    const fees = Number(await Transaction.sum('fee'));
    assert.equal(fees, 2 * 15 * 5); // 5 free sends each, then ₦5
    assert.equal(await balance(alice) + await balance(bob), 20000 - fees);
    assert.equal(await PlatformAccount.currentBalance(), fees); // no fee lost under concurrency
});

test('concurrent sends cannot double-spend', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => send(alice, 'BOB', 6000)));
    assert.equal(results.filter(r => r.status === 200).length, 1);
    assert.equal(await balance(alice), 4000);
});

test('merchant payments take commission, respect the daily limit and frozen wallets', async () => {
    assert.equal((await charge('ALICE', 1000)).transaction.netAmount, 985);
    assert.equal(await balance(alice), 9000);
    assert.equal(await balance(shop), 985);

    await alice.update({ dailyLimit: 1500 });
    assert.equal((await charge('ALICE', 501)).message, 'Daily limit would be exceeded');
    assert.equal((await charge('ALICE', 500)).status, 200);

    await Wallet.update({ status: 'frozen' }, { where: { userId: bob.id } });
    assert.equal((await charge('BOB', 100)).status, 403);
    assert.equal((await charge('BOB', -100)).status, 400);
});

test('sales revenue excludes fees that the sender paid', async () => {
    for (let i = 0; i < 6; i++) await send(alice, 'SHOP', 100); // the 6th costs alice ₦5
    await charge('BOB', 1000); // ₦15 commission
    const { sales } = await call('GET', '/api/merchants/sales', { as: shop });
    assert.equal(sales.totalFees, 15);
    assert.equal(sales.netRevenue, await balance(shop));
});

test('admin top-ups must be a positive amount', async () => {
    const add = (amount) => call('POST', `/api/admin/users/${bob.id}/add-funds`, { as: admin, body: { amount, reason: 'Cash' } });
    for (const bad of ['abc', -5, 0, null, 'NaN']) assert.equal((await add(bad)).status, 400, String(bad));
    assert.equal((await add(250.5)).newBalance, 10250.5);
    assert.equal(await balance(bob), 10250.5);
});

test('admin routes reject other roles and invalid statuses', async () => {
    assert.equal((await call('GET', '/api/admin/stats', { as: alice })).status, 403);
    assert.equal((await call('GET', '/api/admin/stats', { as: admin })).status, 200);
    assert.equal((await call('PUT', `/api/admin/users/${bob.id}/status`, { as: admin, body: { status: 'x' } })).status, 400);
});

test('self top-up is off unless explicitly enabled', async () => {
    const load = () => call('POST', '/api/wallet/load', { as: alice, body: { amount: 500 } });
    assert.equal((await load()).status, 403);
    process.env.ALLOW_SELF_TOPUP = 'true';
    try {
        assert.equal((await load()).newBalance, 10500);
    } finally {
        delete process.env.ALLOW_SELF_TOPUP;
    }
});

test('bad IDs and query values are 400s, not database errors', async () => {
    for (const path of ['/api/transactions/abc', '/api/transactions/history?page=0',
        '/api/transactions/history?limit=100000', '/api/transactions/history?type=x']) {
        assert.equal((await call('GET', path, { as: alice })).status, 400, path);
    }
    assert.equal((await call('GET', '/api/transactions/history?page=1&limit=5', { as: alice })).status, 200);
    assert.equal((await call('GET', '/api/wallet/summary', { as: alice })).summary.dailyRemaining, 50000);
    assert.equal((await call('GET', '/api/merchants/stats', { as: shop })).status, 200);
});

test('recipient search and student lookup expose no private data', async () => {
    const find = (q) => call('GET', `/api/transactions/recipients?q=${encodeURIComponent(q)}`, { as: alice });
    assert.deepEqual((await find('bo')).recipients, [{ studentId: 'BOB', name: 'BOB', role: 'student' }]);
    assert.deepEqual((await find('%%')).recipients, []); // no wildcard dump of every user
    assert.deepEqual((await find('admin')).recipients, []);
    assert.equal((await find('b')).status, 400);

    const lookup = (id, as = shop) => call('GET', `/api/merchants/students/${id}`, { as });
    assert.deepEqual((await lookup('alice')).student, { studentId: 'ALICE', name: 'ALICE' });
    assert.equal((await lookup('SHOP')).status, 404);
    assert.equal((await lookup('BOB', alice)).status, 403);
});

test('history filters, searches and totals', async () => {
    await send(alice, 'BOB', 100);
    await send(bob, 'ALICE', 30);
    await call('POST', `/api/admin/users/${alice.id}/add-funds`, { as: admin, body: { amount: 500, reason: 'Cash' } });
    const history = (query) => call('GET', `/api/transactions/history?${query}`, { as: alice });
    assert.deepEqual((await history('')).totals, { sent: 100, received: 530 });
    assert.equal((await history('direction=sent')).transactions.length, 1);
    assert.equal((await history('direction=received')).transactions.length, 2);
    assert.equal((await history('search=admin%20credit')).transactions.length, 1);

    const all = await call('GET', '/api/admin/transactions?search=bob', { as: admin });
    assert.equal(all.transactions.length, 2);
    assert.deepEqual(all.summary, { volume: 130, completed: 2, pending: 0, failed: 0 });
});

test('admin settings are saved and enforced', async () => {
    const put = (body, as = admin) => call('PUT', '/api/admin/settings', { as, body });
    assert.equal((await send(alice, 'BOB', 5)).status, 400); // default minimum is 10
    assert.equal((await put({ minTransaction: 500 }, alice)).status, 403);
    assert.equal((await put({ minTransaction: 60000 })).status, 400); // above the maximum
    assert.equal((await put({ minTransaction: 500, defaultDailyLimit: 2000, id: 7 })).status, 200);
    assert.equal((await call('GET', '/api/admin/settings', { as: admin })).settings.minTransaction, 500);
    assert.equal((await send(alice, 'BOB', 499)).status, 400);
    assert.equal((await charge('ALICE', 499)).status, 400);
    assert.equal((await send(alice, 'BOB', 500)).status, 200);
    assert.equal(Number((await signup()).user.dailyLimit), 2000);
});

test('a wrong current PIN does not look like an expired session', async () => {
    const res = await call('PUT', '/api/auth/change-pin', { as: bob, body: { currentPin: '0000', newPin: '5678' } });
    assert.equal(res.status, 400);
});

test('merchant payments need the correct student PIN', async () => {
    assert.equal((await charge('ALICE', 100, null)).status, 400);
    assert.equal((await charge('ALICE', 100, '0000')).message, 'Incorrect student PIN');
    assert.equal(await balance(alice), 10000);
    assert.equal((await charge('ALICE', 100)).status, 200);
    assert.equal(await balance(alice), 9900);
});

test('payments and login share one PIN lockout; other failures do not count', async () => {
    const carol = await makeUser('CAROL', 'student', 100);
    const login = (pin) => call('POST', '/api/auth/login', { body: { studentId: 'carol', pin } });
    for (let i = 0; i < 12; i++) assert.equal((await charge('CAROL', 500)).message, 'Student has insufficient balance');
    for (let i = 0; i < 5; i++) assert.equal((await charge('CAROL', 50, '0000')).status, 400);
    for (let i = 0; i < 5; i++) assert.equal((await login('0000')).status, 401);
    assert.equal((await charge('CAROL', 50)).status, 429);
    assert.equal((await login('1234')).status, 429);
    // Naming another account in the body must not dodge the lockout
    const res = await call('PUT', '/api/auth/change-pin', { as: carol, body: { studentId: 'X', currentPin: '1234', newPin: '1111' } });
    assert.equal(res.status, 429);
    assert.equal(await balance(carol), 100);
});

test('admin deposits need a reason and keep an audit trail', async () => {
    const add = (id, body) => call('POST', `/api/admin/users/${id}/add-funds`, { as: admin, body });
    assert.equal((await add(alice.id, { amount: 500 })).status, 400);
    assert.equal((await add(alice.id, { amount: 500, reason: '  ' })).status, 400);
    assert.equal((await add(admin.id, { amount: 500, reason: 'Cash' })).status, 403);

    const before = await balance(alice);
    assert.equal((await add(alice.id, { amount: 500, reason: 'Cash deposit', receiptNumber: 'R-001' })).status, 200);
    const { transactions } = await call('GET', '/api/admin/transactions?type=load', { as: admin });
    assert.equal(transactions[0].description, 'Cash deposit');
    assert.equal(transactions[0].metadata.receiptNumber, 'R-001');
    assert.equal(transactions[0].metadata.previousBalance, before);
    assert.equal(transactions[0].metadata.newBalance, before + 500);

    const { Wallet } = require('../src/models');
    await Wallet.update({ status: 'frozen' }, { where: { userId: alice.id } });
    assert.equal((await add(alice.id, { amount: 500, reason: 'Cash' })).status, 403);
    assert.equal(await balance(alice), before + 500);
});

test('fees go to the platform account, so no money leaves the system', async () => {
    const stats = async () => (await call('GET', '/api/admin/stats', { as: admin })).stats;
    assert.equal((await stats()).systemBalance, 20000);

    assert.equal((await charge('ALICE', 1000)).status, 200); // 1.5% = 15
    for (let i = 0; i < 6; i++) assert.equal((await send(bob, 'ALICE', 100)).status, 200); // the 6th costs 5
    assert.equal((await stats()).feesCollected, 20);
    assert.equal((await stats()).systemBalance, 20000);

    // A rejected payment credits nothing
    assert.equal((await charge('ALICE', 45000)).status, 400);
    assert.equal((await stats()).feesCollected, 20);
});

test('opening the platform account recovers fees deducted before it existed, once', async () => {
    await charge('ALICE', 1000);
    await PlatformAccount.destroy({ where: {} });
    await PlatformAccount.open();
    await PlatformAccount.open();
    assert.equal(await PlatformAccount.currentBalance(), 15);
});
