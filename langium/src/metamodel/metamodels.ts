import { AstUtils, type AstNode, type FileSystemNode, type LangiumDocument, URI, UriUtils } from 'langium';
import type { LangiumSharedServices } from 'langium/lsp';
import type { TextDocument } from 'vscode-languageserver-textdocument';
import type { Range, WorkspaceFolder } from 'vscode-languageserver-types';
import { compilerOf } from '../language/atl-scope-provider.js';
import * as ast from '../language/generated/ast.js';
import { CONSTRAINTS, SVG } from './atlc-metamodels.js';
import { ECORE, ECORE_URI } from './ecore-metamodel.js';
import { parseEcore } from './ecore.js';
import { Classifier, findByFragment, Metamodel, type MetamodelFile } from './model.js';
import { parseXcore } from './xcore.js';

export const METAMODEL_EXTENSIONS = ['.ecore', '.xcore'];

/** Directories with copies of the sources, or without any. */
const IGNORED_DIRECTORIES = ['node_modules', 'out', 'bin', 'build', 'target'];

/** A comment such as `-- @path MM=/Project/MM.ecore` or `-- @nsURI MM=http://…`, as in the editor of Eclipse ATL. */
interface Declaration {
    name: string
    kind: 'path' | 'nsURI'
    value: string
    range: Range
}

const DECLARATION = /^[ \t]*--[ \t]*@(path|nsURI)[ \t]+([^\s=]+)[ \t]*=[ \t]*(.*\S)/gm;

export interface MetamodelProblem {
    message: string
    range: Range
}

interface Resolution {
    metamodels: Map<string, Metamodel>
    problems: MetamodelProblem[]
    /** The files that were read, or searched for. */
    files: Set<string>
}

export function metamodelDeclarations(document: TextDocument): Declaration[] {
    return [...document.getText().matchAll(DECLARATION)].map(m => ({
        kind: m[1] as Declaration['kind'],
        name: m[2],
        value: m[3],
        range: { start: document.positionAt(m.index!), end: document.positionAt(m.index! + m[0].length) }
    }));
}

/** Finds and reads the metamodels of the transformations. */
export class Metamodels {

    readonly ecore: Metamodel;
    /** Those of ATLc, for the files that use them without declaring them. */
    private readonly predefined: ReadonlyMap<string, Metamodel>;
    private readonly files = new Map<string, MetamodelFile | Error>();
    private readonly resolutions = new WeakMap<LangiumDocument, Resolution>();
    private workspaceFiles: URI[] = [];
    private folders: URI[] = [];
    /** The files of the workspace by the URI of their packages, once one is searched for. */
    private byNsURI?: Promise<Map<string, URI>>;

    constructor(private readonly services: LangiumSharedServices) {
        const ecore = withoutLocations(parseEcore(URI.parse(ECORE_URI), ECORE, () => undefined));
        this.files.set(ECORE_URI, ecore);
        this.ecore = new Metamodel(ecore.packages);
        const resolve = (_: string, fragment: string) => findByFragment(ecore.packages, fragment);
        this.predefined = new Map([
            ['Constraints', new Metamodel(withoutLocations(parseXcore(URI.parse('atlc:/constraints.xcore'), CONSTRAINTS, resolve)).packages)],
            ['SVG', new Metamodel(withoutLocations(parseEcore(URI.parse('atlc:/SVG.ecore'), SVG, resolve)).packages)]
        ]);
    }

    /** The metamodel that a unit calls by this name, if it is known. */
    get(node: AstNode, name: string): Metamodel | undefined {
        return this.resolutions.get(AstUtils.getDocument(node))?.metamodels.get(name);
    }

    /** Whether a unit can use this name without declaring it, because ATLc provides the metamodel. */
    isPredefined(node: AstNode, name: string): boolean {
        return this.predefined.has(name) && this.get(node, name) === this.predefined.get(name);
    }

    getProblems(document: LangiumDocument): readonly MetamodelProblem[] {
        return this.resolutions.get(document)?.problems ?? [];
    }

    /** Lists the metamodels of the workspace. They are only read when they are used. */
    async scan(folders: readonly WorkspaceFolder[]): Promise<void> {
        this.folders = folders.map(f => URI.parse(f.uri));
        this.workspaceFiles = [];
        await Promise.all(this.folders.map(f => this.scanDirectory(f)));
        this.workspaceFiles.sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path));
        this.byNsURI = undefined;
    }

    private async scanDirectory(directory: URI): Promise<void> {
        let content: FileSystemNode[];
        try {
            content = await this.services.workspace.FileSystemProvider.readDirectory(directory);
        } catch {
            return;
        }
        await Promise.all(content.map(async ({ uri, isDirectory }) => {
            const name = UriUtils.basename(uri);
            if (isDirectory) {
                if (!name.startsWith('.') && !IGNORED_DIRECTORIES.includes(name)) {
                    await this.scanDirectory(uri);
                }
            } else if (isMetamodelFile(uri)) {
                this.workspaceFiles.push(uri);
            }
        }));
    }

    /** Forgets files that changed, and returns the documents that must be built again. */
    async update(changed: readonly URI[], deleted: readonly URI[]): Promise<LangiumDocument[]> {
        const uris = new Set([...changed, ...deleted].map(String));
        uris.forEach(u => this.files.delete(u));
        this.workspaceFiles = this.workspaceFiles.filter(f => !uris.has(f.toString())).concat(changed);
        this.byNsURI = undefined;
        // A new file can be one that was not found
        return this.services.workspace.LangiumDocuments.all.filter(d => {
            const resolution = this.resolutions.get(d);
            return resolution !== undefined && (resolution.problems.length > 0 || [...uris].some(u => resolution.files.has(u)));
        }).toArray();
    }

    /** Reads the metamodels of a document, before its references are resolved. */
    async prepare(document: LangiumDocument): Promise<void> {
        const resolution: Resolution = { metamodels: new Map(), problems: [], files: new Set() };
        const unit = document.parseResult.value;
        // The compilers of ATL do not have those of ATLc
        if (ast.isModule(unit) && !compilerOf(unit)) {
            // but a transformation can have its own metamodel of SVG
            const declared = [...unit.outModels, ...unit.inModels].map(m => m.metamodel?.name);
            for (const [name, metamodel] of this.predefined) {
                if (name === 'Constraints' || !declared.includes(name)) {
                    resolution.metamodels.set(name, metamodel);
                }
            }
        }
        const settings: unknown = await this.services.workspace.ConfigurationProvider.getConfiguration('atl', 'metamodels');
        for (const [name, value] of Object.entries(settings ?? {})) {
            const uri = await this.findSetting(String(value));
            const metamodel = uri && await this.load(uri, resolution.files);
            if (metamodel instanceof Metamodel) {
                resolution.metamodels.set(name, metamodel);
            }
        }
        for (const { name, kind, value, range } of metamodelDeclarations(document.textDocument)) {
            const uri = kind === 'path' ? await this.findPath(value, document.uri) : await this.findNsURI(value);
            const metamodel = uri ? await this.load(uri, resolution.files) : undefined;
            if (metamodel instanceof Metamodel) {
                resolution.metamodels.set(name, metamodel);
            } else {
                const reason = metamodel?.message ?? (kind === 'path' ? 'this file is not found' : 'no file of the workspace has this URI');
                resolution.problems.push({ range, message: `The metamodel '${name}' cannot be read: ${reason}.` });
            }
        }
        this.resolutions.set(document, resolution);
    }

    private async findSetting(value: string): Promise<URI | undefined> {
        return await this.findNsURI(value) ?? await this.findPath(value);
    }

    /** `/Project/MM.ecore` starts from the workspace of Eclipse, whose projects can be anywhere in ours. */
    private async findPath(path: string, from?: URI): Promise<URI | undefined> {
        const segments = path.replace(/^platform:\/(resource|plugin)/, '').split(/[/\\]/).filter(s => s && s !== '.');
        const directories: URI[] = [];
        for (let uri = from; uri && UriUtils.dirname(uri).path !== uri.path; uri = UriUtils.dirname(uri)) {
            directories.push(UriUtils.dirname(uri));
        }
        const candidates = [...directories, ...this.folders].flatMap(d => {
            const inProject = UriUtils.basename(d) === segments[0] ? [UriUtils.joinPath(d, ...segments.slice(1))] : [];
            return [...inProject, UriUtils.joinPath(d, ...segments)];
        });
        for (const candidate of candidates) {
            if (this.workspaceFiles.some(f => f.path === candidate.path) || await this.exists(candidate)) {
                return candidate;
            }
        }
        // Any project can have a file at a relative path
        return /^([/\\]|platform:)/.test(path) ? this.workspaceFiles.find(f => f.path.endsWith('/' + segments.join('/'))) : undefined;
    }

    private async exists(uri: URI): Promise<boolean> {
        if (this.files.has(uri.toString())) {
            return true;
        }
        try {
            await this.services.workspace.FileSystemProvider.readFile(uri);
            return true;
        } catch {
            return false;
        }
    }

    private async findNsURI(nsURI: string): Promise<URI | undefined> {
        if (nsURI === ECORE_URI) {
            return URI.parse(ECORE_URI);
        }
        this.byNsURI ??= this.indexNsURIs();
        return (await this.byNsURI).get(nsURI);
    }

    private async indexNsURIs(): Promise<Map<string, URI>> {
        const result = new Map<string, URI>();
        const texts = await Promise.all(this.workspaceFiles.map(f => this.read(f).catch(() => '')));
        texts.forEach((text, i) => {
            for (const [, , nsURI] of text.matchAll(/\bnsURI\s*=\s*(["'])(.*?)\1/g)) {
                if (!result.has(nsURI)) {
                    result.set(nsURI, this.workspaceFiles[i]);
                }
            }
        });
        return result;
    }

    private async read(uri: URI): Promise<string> {
        return this.services.workspace.FileSystemProvider.readFile(uri);
    }

    /** Reads a file and those that it refers to, directly or not. */
    private async load(uri: URI, usedFiles: Set<string>): Promise<Metamodel | Error> {
        const pending = [uri];
        const seen = new Set<string>();
        for (const next of pending) {
            const key = next.toString();
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            usedFiles.add(key);
            let file = this.files.get(key);
            if (!file) {
                file = await this.parse(next);
                this.files.set(key, file);
            }
            if (!(file instanceof Error)) {
                for (const dependency of file.dependencies) {
                    const target = await this.findDependency(dependency, file.uri);
                    if (target) {
                        this.dependencies.set(`${key} ${dependency}`, target.toString());
                        pending.push(target);
                    }
                }
            }
        }
        const main = this.files.get(uri.toString())!;
        return main instanceof Error ? main : new Metamodel(main.packages);
    }

    /** The files that references denote, by the URI of the file that contains them and what they contain. */
    private readonly dependencies = new Map<string, string>();

    private async findDependency(dependency: string, from: URI): Promise<URI | undefined> {
        if (dependency.endsWith('/org.eclipse.emf.ecore/model/Ecore.ecore')) {
            return URI.parse(ECORE_URI);
        }
        return /^\w{2,}:/.test(dependency) && !dependency.startsWith('platform:')
            ? await this.findNsURI(dependency)
            : await this.findPath(dependency, from);
    }

    private async parse(uri: URI): Promise<MetamodelFile | Error> {
        try {
            const text = await this.read(uri);
            const parser = UriUtils.extname(uri) === '.xcore' ? parseXcore : parseEcore;
            return parser(uri, text, (dependency, fragment) => this.resolve(uri, dependency, fragment));
        } catch (e) {
            return e instanceof Error ? e : new Error(String(e));
        }
    }

    private resolve(from: URI, dependency: string, fragment: string): Classifier | undefined {
        const file = this.files.get(this.dependencies.get(`${from.toString()} ${dependency}`) ?? '');
        if (file && !(file instanceof Error)) {
            return findByFragment(file.packages, fragment);
        }
        // The metamodels made with UML only refer to it for its primitive types
        return dependency.includes('org.eclipse.uml2.types')
            ? new Classifier('datatype', fragment.split('/').pop()!, { name: 'types', classifiers: [], subpackages: [] })
            : undefined;
    }
}

/** The positions in a metamodel of the server are not those of a file that can be opened. */
function withoutLocations(file: MetamodelFile): MetamodelFile {
    for (const c of file.packages.flatMap(p => p.classifiers)) {
        [c, ...c.properties, ...c.operations].forEach(e => delete e.location);
    }
    return file;
}

export function isMetamodelFile(uri: URI): boolean {
    return METAMODEL_EXTENSIONS.includes(UriUtils.extname(uri));
}
