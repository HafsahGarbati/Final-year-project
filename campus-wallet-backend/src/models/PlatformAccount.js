const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

/**
 * Where transfer fees and merchant commission go. A single row whose balance
 * always equals the sum of `fee` over completed transactions.
 */
const PlatformAccount = sequelize.define('PlatformAccount', {
    id: { type: DataTypes.INTEGER, primaryKey: true, defaultValue: 1 },
    balance: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: 0 }
});

/** Create the account if it is missing, starting with the fees deducted before it existed. */
PlatformAccount.open = () => sequelize.query(`
    INSERT INTO "PlatformAccounts" ("id", "balance", "createdAt", "updatedAt")
    SELECT 1, COALESCE(SUM("fee"), 0), NOW(), NOW() FROM "Transactions" WHERE "status" = 'completed'
    ON CONFLICT ("id") DO NOTHING
`);

/**
 * Credit a fee inside transaction `t`. Call it after lockWallets: every payment
 * then takes its locks in the same order, so they cannot deadlock.
 */
PlatformAccount.credit = async (amount, t) => {
    if (amount <= 0) return;
    await sequelize.query(`
        INSERT INTO "PlatformAccounts" ("id", "balance", "createdAt", "updatedAt")
        VALUES (1, :amount, NOW(), NOW())
        ON CONFLICT ("id") DO UPDATE
        SET "balance" = "PlatformAccounts"."balance" + EXCLUDED."balance", "updatedAt" = NOW()
    `, { replacements: { amount }, transaction: t });
};

PlatformAccount.currentBalance = async () => Number((await PlatformAccount.findByPk(1))?.balance ?? 0);

module.exports = PlatformAccount;
