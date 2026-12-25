/****************************************************************
 *  Copyright (C) 2026 IMT Atlantique
 *
 *  This program and the accompanying materials are made
 *  available under the terms of the Eclipse Public License 2.0
 *  which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 *  Contributors:
 *    - Théo Le Calvar
 *
 *  SPDX-License-Identifier: EPL-2.0
 ****************************************************************/

// Translated from the class Operations of fr.eseo.atlc.compiler, in the repository atol

// The operations of ATL that a solver of ATLc may compute, by their names.

const EQUALITIES = ['=', '!=', '<>'];
const COMPARISONS = ['<', '>', '>=', '<=', ...EQUALITIES];
const CONNECTIVES = ['and', 'or', 'xor', 'implies', 'not'];
/** Those that give a number from other ones. */
const ARITHMETIC = ['+', '.+', '-', '.-', '*', '.*', '/', './', 'div', 'mod', 'abs', 'min', 'max', 'pow', '^', 'sqr', 'dist', 'neg'];
/** Those that give a number from all the elements of a collection: min and max are both. */
const AGGREGATES = ['sum', 'product'];
/** Those that only exist in the constraints. */
const GLOBAL_CONSTRAINTS = ['allDifferent', 'allDifferentExcept0', 'elementOf', 'binPacking'];
/** Those that ask for a value. */
const PREFERENCES = ['stay', 'suggest'];
/** Those on a collection that give a condition. */
const PREDICATES = ['isEmpty', 'notEmpty', 'includes', 'excludes', 'includesAll', 'excludesAll'];
/** Those on a collection that give a single value. */
const SELECTIONS = ['size', 'count', 'first', 'last', 'at', 'indexOf'];
/** Those on a collection that give another one. */
const TRANSFORMATIONS = ['asSet', 'asBag', 'asSequence', 'asOrderedSet', 'flatten', 'including', 'excluding', 'append', 'prepend',
    'union', 'concat', 'intersection', 'symetricDifference', 'insertAt', 'subSequence', 'subOrderedSet'];
/** Those that use an expression that another rule creates. */
const EXPRESSIONS_OF_RULES = ['asExp', 'asExpression', 'toExp', 'toExpression'];
/** Iterators whose body only chooses the elements, or their order. */
const FILTERS = ['select', 'reject', 'any', 'sortedBy'];
const ITERATORS = [...FILTERS, 'forAll', 'exists', 'one', 'collect', 'isUnique'];
/** Those whose operands are not only numbers, conditions or collections. */
const ON_ANY_VALUE = [...EQUALITIES, 'var', 'toConstant', 'oclIsUndefined', 'oclIsKindOf', 'oclIsTypeOf', 'oclAsType'];

const isIn = (...lists: string[][]) => {
    const names = new Set(lists.flat());
    return (operation: string) => names.has(operation);
};

export const isEquality = isIn(EQUALITIES);
/** Equalities and inequalities. With a dot, they apply to the pairs of elements of two collections. */
export const isComparison = isIn(COMPARISONS, COMPARISONS.map(c => '.' + c));
export const isConnective = isIn(CONNECTIVES);
export const isArithmetic = isIn(ARITHMETIC);
export const isAggregate = isIn(AGGREGATES);
export const isGlobalConstraint = isIn(GLOBAL_CONSTRAINTS);
export const isPreference = isIn(PREFERENCES);
export const isPredicate = isIn(PREDICATES);
export const isTransformation = isIn(TRANSFORMATIONS);
export const isExpressionOfARule = isIn(EXPRESSIONS_OF_RULES);
export const isOnAnyValue = isIn(ON_ANY_VALUE);
export const isFilter = isIn(FILTERS);
export const isIteratorSupported = isIn(ITERATORS);

/** Whether the operands are numbers when their type is not known. */
export function isOnNumbers(operation: string): boolean {
    return isComparison(operation) || isArithmetic(operation) || isAggregate(operation) || isGlobalConstraint(operation) || isPreference(operation);
}

/** Those that a helper cannot use to compute a value. */
export const isOnlyInConstraints = isIn(GLOBAL_CONSTRAINTS, PREFERENCES, EXPRESSIONS_OF_RULES, ['var', 'reify']);

/** Whether the operands may be variables. */
export function isSupported(operation: string): boolean {
    return isOnNumbers(operation) || isConnective(operation) || isPredicate(operation) || SELECTIONS.includes(operation)
        || isTransformation(operation) || isExpressionOfARule(operation) || isOnAnyValue(operation) || operation === 'reify';
}

/** Those on a collection whose arguments are elements, or indexes. */
export const isOnElements = isIn(['includes', 'excludes', 'count', 'excluding', 'including', 'append', 'prepend', 'at', 'indexOf', 'insertAt', 'subSequence']);
