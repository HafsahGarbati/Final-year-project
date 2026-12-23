const { Sequelize } = require('sequelize');
require('dotenv').config();

let sequelize;

// Hosted databases need SSL; a local or Docker Postgres has none (set DB_SSL=false)
const useSsl = process.env.DB_SSL
    ? process.env.DB_SSL === 'true'
    : process.env.NODE_ENV === 'production';

// Use DATABASE_URL if available (Render provides this), otherwise use individual env vars
if (process.env.DATABASE_URL) {
    sequelize = new Sequelize(process.env.DATABASE_URL, {
        dialect: 'postgres',
        logging: process.env.NODE_ENV === 'development' ? console.log : false,
        dialectOptions: {
            ssl: useSsl ? {
                require: true,
                rejectUnauthorized: false
            } : false
        },
        pool: {
            max: 10,
            min: 0,
            acquire: 30000,
            idle: 10000
        }
    });
} else {
    sequelize = new Sequelize(
        process.env.DB_NAME,
        process.env.DB_USER,
        process.env.DB_PASSWORD,
        {
            host: process.env.DB_HOST,
            dialect: 'postgres',
            logging: process.env.NODE_ENV === 'development' ? console.log : false,
            pool: {
                max: 10,
                min: 0,
                acquire: 30000,
                idle: 10000
            }
        }
    );
}

module.exports = sequelize;
