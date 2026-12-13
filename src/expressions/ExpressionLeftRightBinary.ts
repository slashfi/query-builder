import type { GenericAny } from '../core-utils';
import { getAstNodeRepository } from '../ast-node-repository';
import type { ExpressionBase } from '../Base';
import { createAstNode } from '../createAstNode';
import { createDataTypeBoolean, type DataTypeBoolean } from '../DataType';
import type { OperatorBinaryBase } from '../operators/base';
import { operatorBinaryLogical } from '../operators/OperatorBinaryLogical';
import { type SqlString, sql } from '../sql-string';

export interface ExpressionLeftRightBinary<
  LeftExpr extends ExpressionBase<GenericAny>,
  Operator extends OperatorBinaryBase,
  RightExpr extends ExpressionBase<GenericAny>,
> extends ExpressionBase<DataTypeBoolean> {
  variant: 'binary_expression';
  type: 'left_right_comparator';
  leftExpr: LeftExpr;
  operator: Operator;
  rightExpr: RightExpr;
  isAggregate: false;
  columnReferences: readonly [
    ...LeftExpr['columnReferences'],
    ...RightExpr['columnReferences'],
  ];
  inferredAliases: [];
}

export const expressionLeftRightBinary = createAstNode<
  ExpressionLeftRightBinary<
    ExpressionBase<GenericAny>,
    OperatorBinaryBase,
    ExpressionBase<GenericAny>
  >
>()({
  class: 'expression',
  variant: 'binary_expression',
  type: 'left_right_comparator',
  create: <
    LeftExpr extends ExpressionBase<GenericAny>,
    Operator extends OperatorBinaryBase,
    RightExpr extends ExpressionBase<GenericAny>,
  >(options: {
    leftExpr: LeftExpr;
    operator: Operator;
    rightExpr: RightExpr;
  }) => {
    return {
      class: 'expression',
      variant: 'binary_expression',
      type: 'left_right_comparator',
      columnReferences: [
        ...options.leftExpr.columnReferences,
        ...options.rightExpr.columnReferences,
      ],
      dataType: createDataTypeBoolean({ isNullable: false }),
      isAggregate: false,
      leftExpr: options.leftExpr,
      operator: options.operator,
      rightExpr: options.rightExpr,
      inferredAliases: [],
    };
  },
  writeSql: (node) => {
    const leftHandExpr = getAstNodeRepository(node.leftExpr).writeSql(
      node.leftExpr,
      node
    );

    const rightHandExpr = getAstNodeRepository(node.rightExpr).writeSql(
      node.rightExpr,
      node
    );

    const op = getAstNodeRepository(node.operator).writeSql(
      node.operator,
      node
    );

    const left = wrapIfLooser(node.leftExpr, leftHandExpr, node.operator);
    const right = wrapIfLooser(node.rightExpr, rightHandExpr, node.operator);

    return sql`${left} ${op} ${right}`;
  },
});

/** Lower binds looser: OR < AND < other binary operators. */
function bindingStrength(operator: OperatorBinaryBase): number {
  if (operatorBinaryLogical.isNode(operator)) {
    return operator.value === 'OR' ? 1 : 2;
  }
  return 3;
}

/**
 * Wraps a child binary expression in parentheses when it binds looser than
 * the parent operator, so that `and(or(a, b), c)` is written as
 * `(a OR b) AND c` and not `a OR b AND c`.
 */
function wrapIfLooser(
  child: ExpressionBase<GenericAny>,
  childSql: SqlString,
  parentOperator: OperatorBinaryBase
): SqlString {
  if (
    expressionLeftRightBinary.isNode(child) &&
    bindingStrength(child.operator) < bindingStrength(parentOperator)
  ) {
    return sql`(${childSql})`;
  }
  return childSql;
}
