import type { ValidationAcceptor } from 'langium';
import { type Rule, type OutPatternElement } from './generated/ast.js';
import type { AtlServices } from './atl-module.js';
/**
 * Register custom validation checks.
 */
export declare function registerValidationChecks(services: AtlServices): void;
/**
 * Implementation of custom validations.
 */
export declare class AtlValidator {
    checkThatRuleStartsWithCapital(rule: Rule, accept: ValidationAcceptor): void;
    checkThatRulesHaveUniqueNames(rule: Rule, accept: ValidationAcceptor): void;
    checkThatOutPatternElementHaveUniqueName(pattern: OutPatternElement, accept: ValidationAcceptor): void;
}
//# sourceMappingURL=atl-validator.d.ts.map