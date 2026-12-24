import type { URI } from 'langium';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { Classifier, type ExternalResolver, findByFragment, type Location, type MetamodelFile, type Package, type TypedElement } from './model.js';
import { parseXml, type XmlElement } from './xml.js';

/** Reads an Ecore file. */
export function parseEcore(uri: URI, text: string, resolveExternal: ExternalResolver): MetamodelFile {
    const document = TextDocument.create(uri.toString(), 'xml', 0, text);
    const root = parseXml(text);
    const dependencies = new Set<string>();
    const packages: Package[] = [];
    const byId = new Map<string, Classifier>();

    function location(element: XmlElement): Location | undefined {
        const offset = element.offsets.get('name');
        return offset === undefined ? undefined : {
            uri,
            range: { start: document.positionAt(offset), end: document.positionAt(offset + element.attributes.get('name')!.length) }
        };
    }

    /** A reference is `#//Class`, `/0/Class` or `file#//Class`, and may follow the type of its target. */
    function reference(value: string): () => Classifier | undefined {
        const separator = value.indexOf('#');
        const file = value.slice(0, Math.max(separator, 0));
        const fragment = value.slice(separator + 1);
        if (file) {
            dependencies.add(file);
            return () => resolveExternal(file, fragment);
        }
        return () => fragment.startsWith('/') ? findByFragment(packages, fragment) : byId.get(fragment);
    }

    /** The references of an attribute, or of the child elements that replace it. */
    function references(element: XmlElement, attribute: string, generic: string): Array<() => Classifier | undefined> {
        const values = (element.attributes.get(attribute) ?? '').split(/\s+/).filter(v => /[#/]/.test(v) || v && !v.includes(':'));
        for (const child of element.children) {
            const value = child.name === attribute ? child.attributes.get('href')
                : child.name === generic ? child.attributes.get('eClassifier') ?? child.children.find(c => c.name === 'eClassifier')?.attributes.get('href')
                    : undefined;
            if (value) {
                values.push(value.split(/\s+/).pop()!);
            }
        }
        return values.map(reference);
    }

    function typed(element: XmlElement): TypedElement {
        const isTrue = (attribute: string) => element.attributes.get(attribute) !== 'false';
        const upperBound = Number(element.attributes.get('upperBound') ?? 1);
        const [type] = references(element, 'eType', 'eGenericType');
        return {
            name: element.attributes.get('name') ?? '',
            location: location(element),
            type: type ?? (element.children.some(c => c.name === 'eGenericType') ? 'any' : 'nothing'),
            many: upperBound > 1 || upperBound < 0,
            ordered: isTrue('ordered'),
            unique: isTrue('unique')
        };
    }

    function classifier(element: XmlElement, owner: Package): Classifier {
        const type = (element.attributes.get('xsi:type') ?? element.attributes.get('xmi:type') ?? '').replace(/^.*:/, '');
        const result = new Classifier(type === 'EEnum' ? 'enum' : type === 'EDataType' ? 'datatype' : 'class', element.attributes.get('name') ?? '', owner);
        result.location = location(element);
        result.abstract = element.attributes.get('abstract') === 'true' || element.attributes.get('interface') === 'true';
        result.instanceClass = element.attributes.get('instanceClassName') ?? element.attributes.get('instanceTypeName');
        result.superTypeRefs.push(...references(element, 'eSuperTypes', 'eGenericSuperTypes'));
        for (const child of element.children) {
            if (child.name === 'eStructuralFeatures') {
                result.properties.push({ ...typed(child), owner: result, readonly: child.attributes.get('changeable') === 'false' });
            } else if (child.name === 'eOperations') {
                result.operations.push({ ...typed(child), owner: result, parameters: child.children.filter(c => c.name === 'eParameters').map(typed) });
            } else if (child.name === 'eLiterals') {
                result.literals.push(...['name', 'literal'].map(a => child.attributes.get(a)).filter((l): l is string => l !== undefined));
            }
        }
        const id = element.attributes.get('xmi:id');
        if (id) {
            byId.set(id, result);
        }
        return result;
    }

    function createPackage(element: XmlElement): Package {
        const result: Package = {
            name: element.attributes.get('name') ?? '',
            nsURI: element.attributes.get('nsURI'),
            location: location(element),
            classifiers: [],
            subpackages: []
        };
        for (const child of element.children) {
            if (child.name === 'eClassifiers') {
                result.classifiers.push(classifier(child, result));
            } else if (child.name === 'eSubpackages') {
                result.subpackages.push(createPackage(child));
            }
        }
        return result;
    }

    const elements = root.name === 'xmi:XMI' ? root.children : [root];
    if (!elements.some(isPackage)) {
        throw new Error('it contains no EPackage');
    }
    // The fragments count all the root elements
    packages.push(...elements.map(e => isPackage(e) ? createPackage(e) : { name: '', classifiers: [], subpackages: [] }));
    return { uri, packages, dependencies: [...dependencies] };
}

function isPackage(element: XmlElement): boolean {
    return /(^|:)EPackage$/.test(element.name);
}
