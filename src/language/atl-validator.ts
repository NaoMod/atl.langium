import type { ValidationAcceptor, ValidationChecks } from 'langium';
import type { AtlAstType, Rule } from './generated/ast.js';
import type { AtlServices } from './atl-module.js';

/**
 * Register custom validation checks.
 */
export function registerValidationChecks(services: AtlServices) {
    const registry = services.validation.ValidationRegistry;
    const validator = services.validation.AtlValidator;
    const checks: ValidationChecks<AtlAstType> = {
        Rule: validator.checkThatRuleStartsWithCapital
    };
    registry.register(checks, validator);
}

/**
 * Implementation of custom validations.
 */
export class AtlValidator {

    checkThatRuleStartsWithCapital(rule: Rule, accept: ValidationAcceptor): void {
        if (rule.name) {
            const firstChar = rule.name.substring(0, 1);
            if (firstChar.toUpperCase() !== firstChar) {
                accept('warning', 'Person name should start with a capital.', { node: rule, property: 'name' });
            }
        }
    }

}
