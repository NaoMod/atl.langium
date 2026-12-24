export interface XmlElement {
    name: string
    attributes: Map<string, string>
    /** The offset of the value of each attribute. */
    offsets: Map<string, number>
    children: XmlElement[]
}

const TOKEN = /<!--[^]*?-->|<\?[^]*?\?>|<!\[CDATA\[[^]*?\]\]>|<![^>]*>|<(\/?)([^\s/>]+)((?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const ATTRIBUTE = /\s+([^\s=>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/dg;
const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

/** Reads the elements of an XML document with the positions of their attributes, and ignores its texts. */
export function parseXml(text: string): XmlElement {
    const root = createElement('');
    const stack = [root];
    for (const match of text.matchAll(TOKEN)) {
        const [token, closing, name, attributes, isEmpty] = match;
        if (name === undefined) {
            continue;
        }
        if (closing) {
            const element = stack.pop();
            if (stack.length === 0 || element?.name !== name) {
                throw new Error(`unexpected </${name}>`);
            }
            continue;
        }
        const element = createElement(name);
        const start = match.index! + token.indexOf(name) + name.length;
        for (const attribute of attributes.matchAll(ATTRIBUTE)) {
            const group = attribute[2] === undefined ? 3 : 2;
            element.attributes.set(attribute[1], unescape(attribute[group]));
            element.offsets.set(attribute[1], start + attribute.indices![group]![0]);
        }
        stack[stack.length - 1].children.push(element);
        if (!isEmpty) {
            stack.push(element);
        }
    }
    if (stack.length > 1 || root.children.length !== 1) {
        throw new Error(stack.length > 1 ? `<${stack[stack.length - 1].name}> is not closed` : 'not an XML document');
    }
    return root.children[0];
}

function createElement(name: string): XmlElement {
    return { name, attributes: new Map(), offsets: new Map(), children: [] };
}

function unescape(value: string): string {
    return value.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hexadecimal, decimal, name) =>
        name ? ENTITIES[name] ?? all : String.fromCodePoint(hexadecimal ? parseInt(hexadecimal, 16) : Number(decimal)));
}
