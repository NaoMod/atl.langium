/**
 * Register custom validation checks.
 */
export function registerValidationChecks(services) {
    const registry = services.validation.ValidationRegistry;
    const validator = services.validation.AtlValidator;
    const checks = {
        Rule: validator.checkThatRuleStartsWithCapital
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
                accept('warning', 'Person name should start with a capital.', { node: rule, property: 'name' });
            }
        }
    }
}
//# sourceMappingURL=atl-validator.js.map