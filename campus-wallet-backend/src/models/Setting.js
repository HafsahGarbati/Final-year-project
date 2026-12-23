const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { MIN_TRANSACTION_AMOUNT, MAX_TRANSACTION_AMOUNT, DEFAULT_DAILY_LIMIT, DEFAULT_COMMISSION_RATE } = require('../config/constants');

// DECIMAL comes back from Postgres as a string; expose it as a number
const money = (name, defaultValue) => ({
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue,
    get() {
        return Number(this.getDataValue(name));
    }
});

/** System-wide settings, held in a single row. */
const Setting = sequelize.define('Setting', {
    id: { type: DataTypes.INTEGER, primaryKey: true, defaultValue: 1 },
    minTransaction: money('minTransaction', MIN_TRANSACTION_AMOUNT),
    maxTransaction: money('maxTransaction', MAX_TRANSACTION_AMOUNT),
    // These two apply to accounts created after the change
    defaultDailyLimit: money('defaultDailyLimit', DEFAULT_DAILY_LIMIT),
    merchantCommission: money('merchantCommission', DEFAULT_COMMISSION_RATE)
});

/** The saved settings, or the defaults if nobody has changed them yet. */
Setting.current = async () => await Setting.findByPk(1) || Setting.build();

Setting.prototype.toPublic = function () {
    const { minTransaction, maxTransaction, defaultDailyLimit, merchantCommission } = this;
    return { minTransaction, maxTransaction, defaultDailyLimit, merchantCommission };
};

module.exports = Setting;
