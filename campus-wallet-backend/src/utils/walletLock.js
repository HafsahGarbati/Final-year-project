const { Wallet } = require('../models');
const AppError = require('./AppError');

/**
 * Lock the wallets of the given users for the rest of transaction `t`.
 *
 * Rows are always locked in userId order, so two opposite transfers (A->B and
 * B->A) queue up behind each other instead of deadlocking.
 *
 * @returns {Promise<Wallet[]>} wallets, in the same order as `userIds`
 */
exports.lockWallets = async (userIds, t) => {
    const byUser = {};
    for (const userId of [...userIds].sort()) {
        const wallet = await Wallet.findOne({
            where: { userId },
            transaction: t,
            lock: t.LOCK.UPDATE
        });
        if (!wallet) throw new AppError(404, 'Wallet not found');
        byUser[userId] = wallet;
    }
    return userIds.map(id => byUser[id]);
};
