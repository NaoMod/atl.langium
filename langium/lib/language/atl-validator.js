import { isRule, isOutPatternElement } from './generated/ast.js';
/**
 * Register custom validation checks.
 */
export function registerValidationChecks(services) {
    const registry = services.validation.ValidationRegistry;
    const validator = services.validation.AtlValidator;
    const checks = {
        Rule: [validator.checkThatRuleStartsWithCapital, validator.checkThatRulesHaveUniqueNames],
        OutPatternElement: [validator.checkThatOutPatternElementHaveUniqueName]
    };
    registry.register(checks, validator);
}
/**
 * Implementation of custom validations.
 */
export class AtlValidator {
    checkThatRuleStartsWithCapital(rule, accept) {
        if (rule.name) {
            const firstChar = rule.name.substring(0, 1);
            if (firstChar.toUpperCase() !== firstChar) {
                accept('warning', 'Rule name should start with a capital.', { node: rule, property: 'name' });
            }
        }
    }
    checkThatRulesHaveUniqueNames(rule, accept) {
        if (rule.name) {
            const rules = rule.$container.elements.filter(e => isRule(e));
            if (rules.filter(r => r.name === rule.name).length > 1) {
                accept('error', 'Rule names must be unique.', { node: rule, property: 'name' });
            }
        }
    }
    checkThatOutPatternElementHaveUniqueName(pattern, accept) {
        if (pattern.varName) {
            const patterns = pattern.$container.elements.filter(e => isOutPatternElement(e));
            if (patterns.filter(p => p.varName === pattern.varName).length > 1) {
                accept('error', 'Out patterns in a rule must have a unique variable name.', { node: pattern, property: 'varName' });
            }
        }
    }
}
//# sourceMappingURL=atl-validator.js.map