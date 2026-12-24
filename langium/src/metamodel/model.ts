import type { URI } from 'langium';
import type { Range } from 'vscode-languageserver-types';

/** Where a name is declared. The metamodels that this server contains have none. */
export interface Location {
    uri: URI
    range: Range
}

interface Named {
    name: string
    location?: Location
}

export interface Package extends Named {
    nsURI?: string
    classifiers: Classifier[]
    subpackages: Package[]
}

/** The value of a property, of a parameter or of an operation. */
export interface TypedElement extends Named {
    /** Nothing for an operation without a result, any value for a type parameter, or a type that may not be found. */
    type: 'nothing' | 'any' | (() => Classifier | undefined)
    many: boolean
    ordered: boolean
    unique: boolean
}

export interface Property extends TypedElement {
    owner: Classifier
    readonly: boolean
}

export interface ClassOperation extends TypedElement {
    owner: Classifier
    parameters: TypedElement[]
}

export class Classifier implements Named {

    abstract = false;
    location?: Location;
    /** The Java class of a data type. */
    instanceClass?: string;
    /** The names and the labels of the literals of an enumeration. */
    readonly literals: string[] = [];
    readonly superTypeRefs: Array<() => Classifier | undefined> = [];
    readonly properties: Property[] = [];
    readonly operations: ClassOperation[] = [];

    constructor(readonly kind: 'class' | 'enum' | 'datatype', readonly name: string, readonly owner: Package) {
    }

    /** The class itself, then its direct and indirect super types. */
    get hierarchy(): Classifier[] {
        const result = new Set<Classifier>([this]);
        for (const c of result) {
            c.superTypeRefs.forEach(ref => {
                const superType = ref();
                if (superType) {
                    result.add(superType);
                }
            });
        }
        return [...result];
    }

    /** The direct and indirect super types, those of the last direct one first. */
    get superTypes(): Classifier[] {
        const result = new Set<Classifier>();
        const seen = new Set<Classifier>([this]);
        const addSuperTypes = (c: Classifier) => c.superTypeRefs.forEach(ref => {
            const superType = ref();
            if (superType && !seen.has(superType)) {
                seen.add(superType);
                addSuperTypes(superType);
                result.add(superType);
            }
        });
        addSuperTypes(this);
        return [...result].reverse();
    }

    /** Whether a super type is in a metamodel that was not found: the class can then have other members. */
    get isIncomplete(): boolean {
        return this.hierarchy.some(c => c.superTypeRefs.some(ref => !ref()));
    }

    get allProperties(): Property[] {
        return this.hierarchy.flatMap(c => c.properties);
    }

    get allOperations(): ClassOperation[] {
        return this.hierarchy.flatMap(c => c.operations);
    }

    property(name: string): Property | undefined {
        return this.allProperties.find(p => p.name === name);
    }
}

export class Metamodel {

    private readonly byName = new Map<string, Classifier>();

    constructor(readonly packages: readonly Package[]) {
        packages.forEach(p => this.add(p));
    }

    private add(p: Package): void {
        for (const c of p.classifiers) {
            // ATL also accepts MM!"Package::Name"
            for (const name of [c.name, `${p.name}::${c.name}`]) {
                if (!this.byName.has(name)) {
                    this.byName.set(name, c);
                }
            }
        }
        p.subpackages.forEach(s => this.add(s));
    }

    find(name: string): Classifier | undefined {
        return this.byName.get(name);
    }

    get classifiers(): Classifier[] {
        return [...new Set(this.byName.values())];
    }
}

/** What a file contains, before its references are resolved. */
export interface MetamodelFile {
    uri: URI
    packages: Package[]
    /** The other files that it refers to, as they are written. */
    dependencies: string[]
}

/** Finds a classifier of another file that is loaded. */
export type ExternalResolver = (file: string, fragment: string) => Classifier | undefined;

/** Follows the path of a fragment such as `//Class` or `/1/subpackage/Class`. */
export function findByFragment(packages: readonly Package[], fragment: string): Classifier | undefined {
    const [, root, ...path] = fragment.split('/');
    let current: Package | undefined = packages[root ? Number(root) : 0];
    for (const [i, segment] of path.entries()) {
        const index = /^@(\w+)\.(\d+)$/.exec(segment);
        if (i === path.length - 1) {
            return index ? current?.classifiers[Number(index[2])] : findByName(current?.classifiers ?? [], segment);
        }
        current = index ? current?.subpackages[Number(index[2])] : current?.subpackages.find(p => p.name === segment);
    }
    return undefined;
}

/** A name shared by several elements is followed by an index, as in `Class.1` for the second one. */
function findByName(classifiers: readonly Classifier[], segment: string): Classifier | undefined {
    const [, name, index] = /^(.*)\.(\d+)$/.exec(segment) ?? [];
    return classifiers.find(c => c.name === segment) ?? classifiers.filter(c => c.name === name)[Number(index)];
}
