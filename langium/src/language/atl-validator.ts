import type { ValidationAcceptor, ValidationChecks } from 'langium';
import { isRule, type AtlAstType, type Rule, type OclModelElement, type OutPatternElement, isOutPatternElement } from './generated/ast.js';
import type { AtlServices } from './atl-module.js';
import type { Metamodels } from '../metamodel/metamodels.js';

/**
 * Register custom validation checks.
 */
export function registerValidationChecks(services: AtlServices) {
    const registry = services.validation.ValidationRegistry;
    const validator = services.validation.AtlValidator;
    const checks: ValidationChecks<AtlAstType> = {
        Rule: [validator.checkThatRuleStartsWithCapital, validator.checkThatRulesHaveUniqueNames],
        OclModelElement: validator.checkThatClassExists,
        OutPatternElement: [validator.checkThatOutPatternElementHaveUniqueName]
    };
    registry.register(checks, validator);
}

/**
 * Implementation of custom validations.
 */
export class AtlValidator {

    private readonly metamodels: Metamodels;

    constructor(services: AtlServices) {
        this.metamodels = services.shared.metamodel.Metamodels;
    }

    checkThatClassExists(element: OclModelElement, accept: ValidationAcceptor): void {
        const metamodel = this.metamodels.get(element, element.metamodel.$refText);
        if (metamodel && element.name && !metamodel.find(element.name)) {
            accept('error', `The metamodel '${element.metamodel.$refText}' has no class '${element.name}'.`, { node: element, property: 'name' });
        }
    }

    checkThatRuleStartsWithCapital(rule: Rule, accept: ValidationAcceptor): void {
        if (rule.name) {
            const firstChar = rule.name.substring(0, 1);
            if (firstChar.toUpperCase() !== firstChar) {
                accept('warning', 'Rule name should start with a capital.', { node: rule, property: 'name' });
            }
        }
    }

    checkThatRulesHaveUniqueNames(rule: Rule, accept: ValidationAcceptor): void {
        if (rule.name) {
            const rules = rule.$container.elements.filter(e => isRule(e)) as Rule[];
            if (rules.filter(r => r.name === rule.name).length > 1) {
                accept('error', 'Rule names must be unique.', { node: rule, property: 'name' });
            }
        }
    }

    checkThatOutPatternElementHaveUniqueName(pattern: OutPatternElement, accept: ValidationAcceptor): void {
        if (pattern.varName) {
            const patterns = pattern.$container.elements.filter(e => isOutPatternElement(e)) as OutPatternElement[];
            if (patterns.filter(p => p.varName === pattern.varName).length > 1) {
                accept('error', 'Out patterns in a rule must have a unique variable name.', { node: pattern, property: 'varName' });
            }
        }
    }
}
