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

// Translated from fr.eseo.atl.typing, in the repository atol

import { type AstNode, AstUtils } from 'langium';
import * as ast from '../language/generated/ast.js';
import type { ConstraintChecker } from './constraint-checker.js';
import { ANY, BOOLEAN, type ClassType, collectionOf, conformsTo, isConstraintsClass, mayConformTo, type Type, typeOfElement, typeToString } from './types.js';
import { type Problem, type Typing, withArticle } from './typing.js';

const PREDICATES = ['select', 'selectBy', 'reject', 'forAll', 'exists', 'any', 'one'];

/** Checks that the values of a unit have the types that are declared or required. */
export class TypeChecker {

    /** @param constraints for a unit that ATLc can compile */
    constructor(private readonly typing: Typing, private readonly constraints?: ConstraintChecker) {
    }

    /** The problems of a unit, including those that the inference finds. */
    check(unit: ast.Unit): Problem[] {
        AstUtils.streamAst(unit).forEach(node => {
            this.checkNode(node);
            // resolves every operation and property, even where nothing is expected
            if (ast.isOclExpression(node)) {
                this.typing.inferredType(node);
            }
        });
        return this.typing.problems.filter(p => AstUtils.findRootNode(p.node) === unit
            // ATLc does not use the kinds that are declared there
            && !(p.kind === 'collection-kind' && this.constraints?.isInConstraint(p.node)));
    }

    private checkNode(node: AstNode): void {
        if (ast.isOclFeature(node) && isSignatureOnly(node)) {
            return;
        }
        if (ast.isOperation(node)) {
            this.checkConformsTo(node.body, this.typing.resultType(node), `The result of '${node.name}'`);
        } else if (ast.isAttribute(node)) {
            this.checkConformsTo(node.initExpression, this.typing.resultType(node), `The value of '${node.name}'`);
        } else if (ast.isVariableDeclaration(node) || ast.isRuleVariableDeclaration(node) || ast.isTuplePart(node)) {
            this.checkConformsTo(node.initExpression, this.typing.variableType(node), `The value of '${node.varName}'`);
        } else if (ast.isIterateExp(node)) {
            this.checkConformsTo(node.body, node.result && this.typing.variableType(node.result), 'The body of the iteration');
        } else if (ast.isIfExp(node) || ast.isIfStat(node)) {
            this.checkConformsTo(node.condition, BOOLEAN, 'The condition');
        } else if (ast.isIteratorExp(node) && PREDICATES.includes(node.name)) {
            this.checkConformsTo(node.body, BOOLEAN, `The body of '${node.name}'`);
        } else if (ast.isInPattern(node)) {
            this.checkConformsTo(node.filter, BOOLEAN, 'The filter');
        } else if (ast.isBinding(node)) {
            this.checkBinding(node);
        } else if (ast.isBindingStat(node)) {
            this.checkAssigned(node.value, this.typing.inferredType(node.source), 'The value');
        }
    }

    private checkBinding(binding: ast.Binding): void {
        const target = this.typing.declaredType(binding.$container.type);
        if (target.kind !== 'class' || !binding.propertyName) {
            return;
        }
        const property = this.typing.boundProperty(binding)?.type ?? constraintsOf(target);
        if (property) {
            this.checkAssigned(binding.value, property, `The value of '${binding.propertyName}'`);
        } else if (!target.classifier.isIncomplete) {
            this.typing.report('warning', 'unknown-property', binding, `There is no property '${binding.propertyName}' on ${typeToString(target)}.`);
        }
    }

    private checkAssigned(value: ast.OclExpression | undefined, property: Type, what: string): void {
        // a single value is accepted where several are
        const isSingle = property.kind === 'collection' && this.typing.inferredType(value).kind !== 'collection';
        this.checkConformsTo(value, isSingle ? property.element : property, what, true);
    }

    /**
     * Literals, and the branches of conditions, are checked element by element: they may mix types that each conform to
     * the expected one, but whose common supertype does not.
     *
     * @param isAssigned a binding accepts any kind of collection, flattens it, and resolves source elements
     */
    private checkConformsTo(expression: ast.OclExpression | undefined, expected: Type | undefined, what: string, isAssigned = false): void {
        if (!expression || !expected) {
            return;
        }
        const inferred = this.typing.inferredType(expression);
        const actual = isAssigned ? flatten(inferred) : inferred;
        if (conformsTo(actual, expected)) {
            return;
        }
        // a condition on each element of a collection
        if (expected === BOOLEAN && actual.kind === 'collection' && actual.element === BOOLEAN && this.constraints?.isInConstraint(expression)) {
            return;
        }
        const onlyKindsDiffer = conformsTo(actual, expected, true);
        if (onlyKindsDiffer && isAssigned) {
            return;
        }
        if (ast.isLetExp(expression)) {
            this.checkConformsTo(expression.in_, expected, what, isAssigned);
        } else if (ast.isIfExp(expression)) {
            this.checkConformsTo(expression.thenExpression, expected, what, isAssigned);
            this.checkConformsTo(expression.elseExpression, expected, what, isAssigned);
        } else if (ast.isCollectionExp(expression) && expected.kind === 'collection' && !onlyKindsDiffer) {
            for (const element of expression.elements) {
                const isFlattened = isAssigned && this.typing.inferredType(element).kind === 'collection';
                this.checkConformsTo(element, isFlattened ? expected : expected.element, 'An element of ' + what[0].toLowerCase() + what.slice(1), isAssigned);
            }
        } else if (!isAssigned || !this.isResolvedTo(actual, expected)) {
            this.typing.report(
                // the value may have the right type when the transformation runs
                mayConformTo(actual, expected) ? 'warning' : 'error',
                onlyKindsDiffer ? 'collection-kind' : 'incompatible-types',
                expression,
                `${what} is ${withArticle(actual)}, but ${withArticle(expected)} is expected.`);
        }
    }

    /** In a binding, ATL replaces a source element by the target element of the rule that matches it. */
    private isResolvedTo(actual: Type, expected: Type): boolean {
        if (actual.kind === 'collection') {
            return expected.kind === 'collection' && this.isResolvedTo(actual.element, expected.element);
        }
        return (actual.kind === 'class' || actual === ANY) && this.typing.rules.some(rule =>
            this.typing.matches(rule, actual) && conformsTo(this.typing.ruleResultType(rule).defaultType, expected));
    }
}

/** The libraries that describe the operations of OCL and ATOL give this text as the body of every helper. */
function isSignatureOnly(feature: ast.OclFeature): boolean {
    const body = ast.isOperation(feature) ? feature.body : ast.isAttribute(feature) ? feature.initExpression : undefined;
    return ast.isStringExp(body) && body.$cstNode?.text === "'only for typing'";
}

/**
 * In ATLc, the name of a binding of a group is a label, and its value is what the group contains. A single constraint
 * is the value of a property that the metamodel does not have, such as `value`.
 */
function constraintsOf(target: ClassType): Type | undefined {
    const { name, owner } = target.classifier;
    const group = isConstraintsClass(target, name) ? owner.classifiers.find(c => c.name === 'ExpressionGroup') : undefined;
    const property = group?.property('expressions');
    return property && typeOfElement(property);
}

function flatten(type: Type): Type {
    return type.kind === 'collection' && type.element.kind === 'collection' ? flatten(collectionOf(type.collection, type.element.element)) : type;
}
