import type { ValidationAcceptor, ValidationChecks } from 'langium';
import type { AtlAstType, Person } from './generated/ast.js';
import type { AtlServices } from './atl-module.js';

/**
 * Register custom validation checks.
 */
export function registerValidationChecks(services: AtlServices) {
    const registry = services.validation.ValidationRegistry;
    const validator = services.validation.AtlValidator;
    const checks: ValidationChecks<AtlAstType> = {
        Person: validator.checkPersonStartsWithCapital
    };
    registry.register(checks, validator);
}

/**
 * Implementation of custom validations.
 */
export class AtlValidator {

    checkPersonStartsWithCapital(person: Person, accept: ValidationAcceptor): void {
        if (person.name) {
            const firstChar = person.name.substring(0, 1);
            if (firstChar.toUpperCase() !== firstChar) {
                accept('warning', 'Person name should start with a capital.', { node: person, property: 'name' });
            }
        }
    }

}
