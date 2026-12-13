import { describe, expect, it } from 'vitest';
import { createDb, createDbDiscriminator } from '../db-helper';
import { and } from '../functions/and';
import { or } from '../functions/or';

interface ILogicalPrecedenceSchema {
  id: string;
  name: string;
  orgId: string;
  isActive: boolean;
}

const testSym = createDbDiscriminator('test');
const db = createDb({
  query: async () => [],
  runQueriesInTransaction: async () => {},
  discriminator: testSym,
  getQueryBuilderIndexes: () => Promise.resolve({ queryBuilderIndexes: {} }),
});

class LogicalPrecedenceTable {
  static Table = db
    .buildTableFromSchema<ILogicalPrecedenceSchema>()
    .tableName('logical_precedence')
    .columns({
      id: (_) => _.varchar(),
      name: (_) => _.varchar(),
      orgId: (_) => _.varchar(),
      isActive: (_) => _.boolean(),
    })
    .defaultAlias('lp')
    .primaryKey('id')
    .build();
}

const prefix =
  'SELECT "lp"."id" as "lp_id" FROM "public"."logical_precedence"  AS "lp"  WHERE ';

describe('logical operator precedence', () => {
  it('wraps an OR operand of and() in parentheses', () => {
    const query = db
      .from(LogicalPrecedenceTable)
      .select((_) => [_.lp.id])
      .where((_) =>
        and(
          or(_.lp.name.equals('a'), _.lp.name.equals('b')),
          _.lp.orgId.equals('org1')
        )
      )
      .getSqlString();

    expect(query.getQuery()).toEqual(
      `${prefix}("lp"."name" = $1 OR "lp"."name" = $2) AND "lp"."orgId" = $3`
    );
    expect(query.getParameters()).toEqual(['a', 'b', 'org1']);
  });

  it('wraps an OR right operand of and() in parentheses', () => {
    const query = db
      .from(LogicalPrecedenceTable)
      .select((_) => [_.lp.id])
      .where((_) =>
        and(
          _.lp.orgId.equals('org1'),
          or(_.lp.name.equals('a'), _.lp.name.equals('b'))
        )
      )
      .getSqlString();

    expect(query.getQuery()).toEqual(
      `${prefix}"lp"."orgId" = $1 AND ("lp"."name" = $2 OR "lp"."name" = $3)`
    );
    expect(query.getParameters()).toEqual(['org1', 'a', 'b']);
  });

  it('wraps the result of the .or() method when passed to and()', () => {
    const query = db
      .from(LogicalPrecedenceTable)
      .select((_) => [_.lp.id])
      .where((_) =>
        and(
          _.lp.name.equals('a').or(_.lp.name.equals('b')),
          _.lp.orgId.equals('org1')
        )
      )
      .getSqlString();

    expect(query.getQuery()).toEqual(
      `${prefix}("lp"."name" = $1 OR "lp"."name" = $2) AND "lp"."orgId" = $3`
    );
    expect(query.getParameters()).toEqual(['a', 'b', 'org1']);
  });

  it('wraps OR operands at every nesting level', () => {
    const query = db
      .from(LogicalPrecedenceTable)
      .select((_) => [_.lp.id])
      .where((_) =>
        and(
          or(
            and(
              _.lp.orgId.equals('org1'),
              or(_.lp.name.equals('a'), _.lp.name.equals('b'))
            ),
            _.lp.isActive.equals(true)
          ),
          _.lp.id.equals('1')
        )
      )
      .getSqlString();

    expect(query.getQuery()).toEqual(
      `${prefix}("lp"."orgId" = $1 AND ("lp"."name" = $2 OR "lp"."name" = $3) OR "lp"."isActive" = $4) AND "lp"."id" = $5`
    );
    expect(query.getParameters()).toEqual(['org1', 'a', 'b', true, '1']);
  });

  it('wraps a logical operand of a comparison', () => {
    const query = db
      .from(LogicalPrecedenceTable)
      .select((_) => [_.lp.id])
      .where((_) =>
        _.lp.isActive.equals(true).or(_.lp.name.equals('a')).equals(false)
      )
      .getSqlString();

    expect(query.getQuery()).toEqual(
      `${prefix}("lp"."isActive" = $1 OR "lp"."name" = $2) = $3`
    );
    expect(query.getParameters()).toEqual([true, 'a', false]);
  });

  it('does not add parentheses to a chain of and()', () => {
    const query = db
      .from(LogicalPrecedenceTable)
      .select((_) => [_.lp.id])
      .where((_) =>
        and(
          _.lp.name.equals('a'),
          _.lp.name.equals('b'),
          _.lp.orgId.equals('org1')
        )
      )
      .getSqlString();

    expect(query.getQuery()).toEqual(
      `${prefix}"lp"."name" = $1 AND "lp"."name" = $2 AND "lp"."orgId" = $3`
    );
  });

  it('does not add parentheses to an and() operand of or()', () => {
    const query = db
      .from(LogicalPrecedenceTable)
      .select((_) => [_.lp.id])
      .where((_) =>
        or(
          and(_.lp.name.equals('a'), _.lp.name.equals('b')),
          _.lp.orgId.equals('org1')
        )
      )
      .getSqlString();

    expect(query.getQuery()).toEqual(
      `${prefix}"lp"."name" = $1 AND "lp"."name" = $2 OR "lp"."orgId" = $3`
    );
  });
});
