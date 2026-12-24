import { type CstNode, DefaultValueConverter, type GrammarAST, type ValueType } from 'langium';

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };

/**
 * Converts names and strings as the ATL lexer does: both may be quoted (with `"` and `'`) and accept
 * the same escape sequences, including octal ones such as `\101`.
 */
export class AtlValueConverter extends DefaultValueConverter {

    protected override runConverter(rule: GrammarAST.AbstractRule, input: string, cstNode: CstNode): ValueType {
        switch (rule.name) {
            case 'ID': return input.startsWith('"') ? unquote(input) : input;
            case 'STRING': return unquote(input);
            default: return super.runConverter(rule, input, cstNode);
        }
    }
}

function unquote(input: string): string {
    return input.slice(1, -1).replace(/\\([0-3][0-7]{0,2}|[4-7][0-7]?|[^])/g, (_, escaped: string) =>
        /^[0-7]/.test(escaped) ? String.fromCharCode(parseInt(escaped, 8)) : ESCAPES[escaped] ?? escaped);
}
