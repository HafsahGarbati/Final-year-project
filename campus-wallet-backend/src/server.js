require('dotenv').config();

const app = require('./app');
const sequelize = require('./config/database');
const { PlatformAccount } = require('./models');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not set. Generate one with: openssl rand -hex 32');
        }

        // Test database connection
        await sequelize.authenticate();
        console.log('✅ Database connection established');

        // Sync models (use { alter: true } for development, { force: false } for production)
        await sequelize.sync({ alter: process.env.NODE_ENV === 'development' });
        await PlatformAccount.open();
        console.log('✅ Database models synchronized');

        // Start server
        app.listen(PORT, () => {
            console.log(`🚀 BUK Pay API running on port ${PORT}`);
            console.log(`📍 Environment: ${process.env.NODE_ENV}`);
        });
    } catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
};

startServer();
