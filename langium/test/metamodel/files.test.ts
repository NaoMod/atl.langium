import { URI } from 'langium';
import { describe, expect, test } from 'vitest';
import { parseEcore } from '../../src/metamodel/ecore.js';
import { Metamodel, type MetamodelFile, type TypedElement } from '../../src/metamodel/model.js';
import { parseXcore } from '../../src/metamodel/xcore.js';

/** One line per member, such as `C.p: Type[*]`. */
function dump(file: MetamodelFile): string[] {
    const typed = (e: TypedElement) => (typeof e.type === 'string' ? e.type : e.type()?.name ?? '?')
        + (e.many ? '[*]' : '') + (e.ordered ? '' : ' unordered') + (e.unique ? '' : ' duplicates');
    return new Metamodel(file.packages).classifiers.flatMap(c => [
        `${c.abstract ? 'abstract ' : ''}${c.kind} ${c.name}`
            + (c.superTypeRefs.length ? ` < ${c.superTypeRefs.map(s => s()?.name ?? '?').join(', ')}` : '')
            + (c.instanceClass ? ` = ${c.instanceClass}` : '') + (c.literals.length ? ` {${c.literals.join(', ')}}` : ''),
        ...c.properties.map(p => `  ${p.name}: ${typed(p)}`),
        ...c.operations.map(o => `  ${o.name}(${o.parameters.map(p => `${p.name}: ${typed(p)}`).join(', ')}): ${typed(o)}`)
    ]);
}

describe('Ecore', () => {
    const parse = (text: string) => parseEcore(URI.file('/M.ecore'), text, (file, fragment) => ({ name: `${file}|${fragment}` }) as never);

    test('classes, properties, operations and data types', () => {
        const file = parse(`<?xml version="1.0"?>
<!-- <eClassifiers name="Comment"/> -->
<ecore:EPackage xmlns:xsi="x" name="m" nsURI="http://m">
  <eClassifiers xsi:type="ecore:EClass" name="A" abstract="true">
    <eStructuralFeatures xsi:type="ecore:EAttribute" name="s" ordered="false" upperBound="-1" unique='false' eType="ecore:EDataType http://e#//EString"/>
    <eStructuralFeatures xsi:type="ecore:EReference" name="sub" upperBound="3" eType="#//sub/C"/>
    <eOperations name="f" eType="#//E"><eParameters name="p" eType="#//A"/><eParameters name="t"><eGenericType eTypeParameter="#//A/T"/></eParameters></eOperations>
    <eOperations name="nothing"/>
  </eClassifiers>
  <eClassifiers xsi:type="ecore:EClass" name="B" eSuperTypes="#//A ecore:EClass other.ecore#//X"/>
  <eClassifiers xsi:type="ecore:EClass" name="G"><eGenericSuperTypes eClassifier="#//B"/></eClassifiers>
  <eClassifiers xsi:type="ecore:EEnum" name="E"><eLiterals name="a" literal="&lt;a&gt;"/></eClassifiers>
  <eClassifiers xsi:type="ecore:EDataType" name="D" instanceClassName="java.lang.String"/>
  <eSubpackages name="sub"><eClassifiers xsi:type="ecore:EClass" name="C"/></eSubpackages>
</ecore:EPackage>`);
        expect(dump(file)).toEqual([
            'abstract class A', '  s: http://e|//EString[*] unordered duplicates', '  sub: C[*]', '  f(p: A, t: any): E', '  nothing(): nothing',
            'class B < A, other.ecore|//X', 'class G < B', 'enum E {a, <a>}', 'datatype D = java.lang.String', 'class C'
        ]);
        expect(file.dependencies).toEqual(['http://e', 'other.ecore']);
        const metamodel = new Metamodel(file.packages);
        expect(metamodel.find('sub::C')).toBe(metamodel.find('C'));
        expect(metamodel.find('B')!.location!.range).toEqual({ start: { line: 9, character: 46 }, end: { line: 9, character: 47 } });
    });

    test('several roots, and classes with the same name', () => {
        expect(dump(parse(`<xmi:XMI xmlns:xsi="x">
  <ecore:EPackage name="m">
    <eClassifiers xsi:type="ecore:EClass" name="A"/>
    <eClassifiers xsi:type="ecore:EClass" name="B" eSuperTypes="/0/A /0/A.1"><eStructuralFeatures name="s" eType="/1/String"/></eClassifiers>
    <eClassifiers xsi:type="ecore:EClass" name="A" abstract="true"/>
  </ecore:EPackage>
  <ecore:EPackage name="types"><eClassifiers xsi:type="ecore:EDataType" name="String"/></ecore:EPackage>
</xmi:XMI>`))).toEqual(['class A', 'class B < A, A', '  s: String', 'datatype String']);
    });

    test.each([['<a><b></a>', 'unexpected </a>'], ['<a>', '<a> is not closed'], ['', 'not an XML document'], ['<a/>', 'it contains no EPackage']])('%s', (text, message) => {
        expect(() => parse(text)).toThrow(message);
    });
});

describe('Xcore', () => {
    const parse = (text: string) => parseXcore(URI.file('/M.xcore'), text, (_, fragment) => ({ name: fragment }) as never);

    test('classes, properties, operations and data types', () => {
        const file = parse(`@Ecore(nsURI="http://m", nsPrefix="m")
@GenModel(a="(", b="x")
package a.b.m
import org.eclipse.emf.ecore.EObject
import java.util.List
annotation "http://x" as X
// class Comment {}
abstract class A<T extends List<T>> extends B<T>, EObject wraps x.Y {
    /* doc */ @X(k="}") String s = "a"
    int[] numbers
    unique String[0..*] names
    contains unordered B[1..*] bs opposite a keys k
    container C[1] c opposite d
    refers C[0..1] e
    readonly derived boolean d get { if (true) { return false } }
    refers T t
    op T ^get(int i, unique B[] bs) throws java.lang.Exception { return null }
    op void nothing()
    refers Unknown u
}
class B<T> { }
interface C {}
enum E { a as "A" = 0, b = -1 c }
type D<K> wraps java.util.Map<K, List<K>>`);
        expect(dump(file)).toEqual([
            'abstract class A < B, //EObject = x.Y', '  s: //EString duplicates', '  numbers: //EInt[*] duplicates', '  names: //EString[*]',
            '  bs: B[*] unordered', '  c: C', '  e: C', '  d: //EBoolean duplicates', '  t: any', '  u: ?',
            '  get(i: //EInt, bs: B[*]): any duplicates', '  nothing(): nothing duplicates',
            'class B', 'abstract class C', 'enum E {a, A, b, c}', 'datatype D = java.util.Map'
        ]);
        expect(file.packages[0]).toMatchObject({ name: 'm', nsURI: 'http://m' });
        expect(new Metamodel(file.packages).find('B')!.location!.range.start).toEqual({ line: 20, character: 6 });
    });

    test.each([['class A {}', "unexpected 'class' at line 1"], ['package m\nclass A {', 'unexpected end of file']])('%s', (text, message) => {
        expect(() => parse(text)).toThrow(message);
    });
});
