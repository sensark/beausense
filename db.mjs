import mysql from 'mysql2/promise';
import { AsyncLocalStorage } from 'node:async_hooks';

export function createDatabase(config) {
  const pool = mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    ssl: config.ssl,
    charset: 'utf8mb4',
    dateStrings: true,
    waitForConnections: true,
    connectionLimit: config.connectionLimit || 10
  });
  pool.pool.on('connection', (connection) => connection.query("SET time_zone='+00:00'"));

  // Queries made inside transaction() are routed to that transaction's connection.
  const transactionContext = new AsyncLocalStorage();
  const query = async (sql, params = []) => {
    const [result] = await (transactionContext.getStore() || pool).query(sql, params);
    return result;
  };

  return {
    prepare(sql) {
      return {
        get: async (...params) => (await query(sql, params))[0],
        all: (...params) => query(sql, params),
        run: async (...params) => {
          const result = await query(sql, params);
          return { changes: result.affectedRows, lastInsertRowid: result.insertId };
        }
      };
    },
    exec: (sql) => query(sql),
    async transaction(work) {
      if (transactionContext.getStore()) return work();
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const result = await transactionContext.run(connection, work);
        await connection.commit();
        return result;
      } catch (error) {
        try { await connection.rollback(); } catch (rollbackError) { console.error('Rollback failed:', rollbackError); }
        throw error;
      } finally {
        connection.release();
      }
    },
    close: () => pool.end()
  };
}

const databaseContext = new AsyncLocalStorage();

export function withDatabase(database, work) {
  return databaseContext.run(database, work);
}

export function createDatabaseRouter(defaultDatabase) {
  const selected = () => databaseContext.getStore() || defaultDatabase;
  return {
    prepare(sql) {
      return {
        get: (...params) => selected().prepare(sql).get(...params),
        all: (...params) => selected().prepare(sql).all(...params),
        run: (...params) => selected().prepare(sql).run(...params)
      };
    },
    exec: (sql) => selected().exec(sql),
    transaction: (work) => selected().transaction(work)
  };
}
