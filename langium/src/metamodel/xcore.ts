import type { URI } from 'langium';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { Classifier, type ExternalResolver, type Location, type MetamodelFile, type Package, type TypedElement } from './model.js';
import { ECORE_URI } from './ecore-metamodel.js';

const TOKEN = /\/\/[^\n]*|\/\*[^]*?\*\/|\s+|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\^?[\p{L}_$][\p{L}\p{N}_$]*|-?\d\w*(?:\.\w+)?|\.\.|[^])/gu;

/** The types that Xcore knows without any import, and the data type of Ecore that each one is. */
const BUILT_IN: Record<string, string> = {
    boolean: 'EBoolean', byte: 'EByte', char: 'EChar', double: 'EDouble', float: 'EFloat', int: 'EInt', long: 'ELong', short: 'EShort',
    Boolean: 'EBooleanObject', Byte: 'EByteObject', Character: 'ECharacterObject', Double: 'EDoubleObject', Float: 'EFloatObject',
    Integer: 'EIntegerObject', Long: 'ELongObject', Short: 'EShortObject', String: 'EString', Object: 'EJavaObject', Class: 'EJavaClass',
    Date: 'EDate', BigDecimal: 'EBigDecimal', BigInteger: 'EBigInteger'
};
const MODIFIERS = new Set(['unordered', 'unique', 'readonly', 'transient', 'volatile', 'unsettable', 'derived', 'id', 'contains', 'container',
    'refers', 'resolving', 'local', 'static']);

interface Token {
    text: string
    offset: number
}

/** Reads the structure of an Xcore file, and skips its annotations and the bodies of its operations. */
export function parseXcore(uri: URI, text: string, resolveExternal: ExternalResolver): MetamodelFile {
    const document = TextDocument.create(uri.toString(), 'xcore', 0, text);
    const tokens = [...text.matchAll(TOKEN)].filter(m => m[1]).map(m => ({ text: m[1], offset: m.index! }));
    let position = 0;
    const result: Package = { name: '', classifiers: [], subpackages: [] };
    const imports = new Map<string, string>();

    const peek = () => tokens[position]?.text;
    const next = (): Token => {
        if (position >= tokens.length) {
            throw new Error('unexpected end of file');
        }
        return tokens[position++];
    };
    const accept = (expected: string) => peek() === expected && Boolean(next());

    function fail(token: Token): never {
        throw new Error(`unexpected '${token.text}' at line ${document.positionAt(token.offset).line + 1}`);
    }

    function expect(expected: string): void {
        const token = next();
        if (token.text !== expected) {
            fail(token);
        }
    }

    function name(): { name: string, location: Location } {
        const token = next();
        if (!/^\^?[\p{L}_$]/u.test(token.text)) {
            fail(token);
        }
        const range = { start: document.positionAt(token.offset), end: document.positionAt(token.offset + token.text.length) };
        return { name: token.text.replace('^', ''), location: { uri, range } };
    }

    function qualifiedName(): string {
        let ret = name().name;
        while (accept('.')) {
            ret += '.' + (accept('*') ? '*' : name().name);
        }
        return ret;
    }

    /** Skips from an opening symbol, which is the next token, to the one that closes it. */
    function skipBlock(open: string, close: string): void {
        expect(open);
        for (let depth = 1; depth > 0;) {
            const { text } = next();
            depth += text === open ? 1 : text === close ? -1 : 0;
        }
    }

    function annotations(): void {
        while (accept('@')) {
            const isEcore = qualifiedName() === 'Ecore';
            if (peek() === '(') {
                const start = position;
                skipBlock('(', ')');
                const key = tokens.slice(start, position).findIndex(t => t.text === 'nsURI');
                if (isEcore && key >= 0) {
                    result.nsURI = tokens[start + key + 2].text.slice(1, -1);
                }
            }
        }
    }

    function generics(): Set<string> {
        const start = position;
        if (peek() === '<') {
            skipBlock('<', '>');
        }
        return new Set(tokens.slice(start, position).map(t => t.text));
    }

    function reference(typeName: string): () => Classifier | undefined {
        const simpleName = typeName.split('.').pop()!;
        const ecoreName = BUILT_IN[simpleName] ?? (imports.get(simpleName) ?? typeName).match(/^org\.eclipse\.emf\.ecore\.(\w+)$/)?.[1];
        return () => result.classifiers.find(c => c.name === simpleName)
            ?? (ecoreName ? resolveExternal(ECORE_URI, `//${ecoreName}`) : undefined);
    }

    /** A type and its multiplicity, such as `Expression[1..*]`. */
    function type(typeParameters: Set<string>): Omit<TypedElement, 'name'> {
        const typeName = qualifiedName();
        generics();
        let many = false;
        if (accept('[')) {
            const bounds: string[] = [];
            while (!accept(']')) {
                bounds.push(next().text);
            }
            const upper = bounds.pop() ?? '*';
            many = upper !== '1' && upper !== '?';
        }
        return {
            type: typeName === 'void' ? 'nothing' : typeParameters.has(typeName) ? 'any' : reference(typeName),
            many, ordered: true, unique: true
        };
    }

    function member(owner: Classifier, classParameters: Set<string>): void {
        annotations();
        const modifiers = new Set<string>();
        while (MODIFIERS.has(peek()) && tokens[position + 1]?.text !== '.') {
            modifiers.add(next().text);
        }
        const isOperation = accept('op');
        const typeParameters = new Set([...classParameters, ...isOperation ? generics() : []]);
        while (isOperation && MODIFIERS.has(peek())) {
            modifiers.add(next().text);
        }
        const isReference = ['contains', 'container', 'refers'].some(m => modifiers.has(m));
        const typed = type(typeParameters);
        const element = { ...typed, ...name(), owner, ordered: !modifiers.has('unordered'), unique: isReference || modifiers.has('unique') };
        if (!isOperation) {
            owner.properties.push({ ...element, readonly: modifiers.has('readonly') });
            if (accept('opposite')) {
                name();
            }
            if (accept('keys')) {
                do {
                    name();
                } while (accept(','));
            }
            if (accept('=')) {
                next();
            }
            while (['get', 'set', 'isSet', 'unset'].includes(peek()) && tokens[position + 1]?.text === '{') {
                next();
                skipBlock('{', '}');
            }
            return;
        }
        const parameters: TypedElement[] = [];
        expect('(');
        while (!accept(')')) {
            annotations();
            while (MODIFIERS.has(peek())) {
                next();
            }
            parameters.push({ ...type(typeParameters), ...name() });
            accept(',');
        }
        if (accept('throws')) {
            do {
                qualifiedName();
            } while (accept(','));
        }
        if (peek() === '{') {
            skipBlock('{', '}');
        }
        owner.operations.push({ ...element, parameters });
    }

    function classifier(kind: Classifier['kind'], isAbstract: boolean): void {
        const { name: className, location } = name();
        const created = new Classifier(kind, className, result);
        created.location = location;
        created.abstract = isAbstract;
        result.classifiers.push(created);
        const typeParameters = generics();
        if (accept('extends')) {
            do {
                created.superTypeRefs.push(reference(qualifiedName()));
                generics();
            } while (accept(','));
        }
        if (accept('wraps')) {
            created.instanceClass = qualifiedName();
            generics();
            while (accept('[')) {
                expect(']');
            }
        }
        if (kind === 'datatype') {
            while (['create', 'convert'].includes(peek())) {
                next();
                skipBlock('{', '}');
            }
            return;
        }
        expect('{');
        while (!accept('}')) {
            if (kind === 'class') {
                member(created, typeParameters);
                continue;
            }
            annotations();
            created.literals.push(name().name);
            if (accept('as')) {
                created.literals.push(next().text.slice(1, -1));
            }
            if (accept('=')) {
                next();
            }
            accept(',');
        }
    }

    annotations();
    expect('package');
    result.name = qualifiedName().split('.').pop()!;
    while (position < tokens.length) {
        annotations();
        const token = next();
        switch (token.text) {
            case 'import': {
                const imported = qualifiedName();
                imports.set(imported.split('.').pop()!, imported);
                break;
            }
            case 'annotation':
                next();
                expect('as');
                name();
                break;
            case 'abstract':
                expect('class');
                classifier('class', true);
                break;
            case 'class':
            case 'interface':
                classifier('class', token.text === 'interface');
                break;
            case 'enum':
                classifier('enum', false);
                break;
            case 'type':
                classifier('datatype', false);
                break;
            default:
                fail(token);
        }
    }
    return { uri, packages: [result], dependencies: [ECORE_URI] };
}
