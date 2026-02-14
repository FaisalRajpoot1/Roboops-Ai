import { DataSource } from 'typeorm'
import path from 'path'
import { environment } from './environment'

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: environment.db.host,
  port: environment.db.port,
  database: environment.db.name,
  username: environment.db.user,
  password: environment.db.password,
  synchronize: environment.isDev,
  logging: environment.isDev,
  entities: [path.join(__dirname, '../models/**/*.{ts,js}')],
  migrations: [path.join(__dirname, '../migrations/**/*.{ts,js}')],
  subscribers: [path.join(__dirname, '../subscribers/**/*.{ts,js}')],
  ssl: environment.isProd ? { rejectUnauthorized: false } : false,
})
