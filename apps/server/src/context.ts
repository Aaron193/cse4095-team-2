// What createApp hands to the routers, middleware, and services that need it.
import type { Knex } from 'knex';
import type { AppConfig } from './config.ts';
import type { FlavorSource } from './services/flavor.ts';

export interface AppContext {
  /** A migrated database: see src/db/knex.ts. */
  db: Knex;
  /** The only way server code reads the time (R5, "The clock"). */
  now: () => Date;
  config: AppConfig;
  /** Where each new day's flavor comes from (task O4-B1); none means the fallback. */
  flavor?: FlavorSource | null;
}
