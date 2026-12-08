// The day's modifiers (task O3-B1): a JSON array of modifier ids on each daily dungeon, chosen
// when the day is created. Days made before this migration have none.
import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('daily_dungeons', (table) => {
    table.text('modifiers').notNullable().defaultTo('[]');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('daily_dungeons', (table) => {
    table.dropColumn('modifiers');
  });
}
