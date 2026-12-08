// The day's flavor (task O4-B1): a JSON object { name, theme } on each daily dungeon, made when
// the day is created. Days made before this migration have none and show the fallback.
import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('daily_dungeons', (table) => {
    table.text('flavor').nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('daily_dungeons', (table) => {
    table.dropColumn('flavor');
  });
}
