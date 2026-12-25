/****************************************************************
 *  Copyright (C) 2018 ESEO
 *  Copyright (C) 2019 ESEO, Université d'Angers
 *  Copyright (C) 2022 IMT Atlantique
 *
 *  This program and the accompanying materials are made
 *  available under the terms of the Eclipse Public License 2.0
 *  which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 *  Contributors:
 *    - Théo Le Calvar
 *    - Frédéric Jouault
 *
 *  SPDX-License-Identifier: EPL-2.0
 ****************************************************************/

// The metamodels that the compilers of ATLc provide, from the repository atol: transformations do not declare them.

/** constraints.xcore, of fr.eseo.atlc.constraints */
export const CONSTRAINTS = `@Ecore(nsURI="http://eris.eseo.fr/ATLC/Constraints")
@GenModel(
    importerID="org.eclipse.emf.importer.ecore",
    modelDirectory="fr.eseo.atlc.constraints/src-gen/main/java",
    complianceLevel="8.0"
)
package fr.eseo.atlc.constraints


abstract class Expression {}

class ExpressionGroup extends Expression {
	contains Expression[*] expressions
	Boolean constraints
	String solver
}

class CompositeExp extends Expression {
	String operatorName
	refers local Expression[1..*] arguments
}

class Constraint extends CompositeExp {
	refers Strength strength
}

class VariableExp extends Expression {
	JavaObject source
	String propertyName
	boolean isConstant
	boolean isVector
	// a constant, unless another constraint uses the same property as a variable
	boolean isConstantByDefault
	// the source is a box of at most one object: the value is undefined without it
	boolean isOptional
	// the source is a set or an ordered set, to which adding an element twice changes nothing
	boolean ^isSet
}

class VariableRelationExp extends VariableExp {
	String relationName
	// options of var(), or null: the greatest number of targets, and the name of the encoding
	Integer max
	String encoding
	// in the same transformation, the relations without var() that may be the opposite of this one, as "name location"
	String[] constantReads
}

// a property of the elements of its argument, which depends on a relation variable
class NavigationExp extends CompositeExp {
	String propertyName
	// with toConstant(): the value before the resolution, for each element
	boolean isConstant
	// with var(): its options are those of VariableRelationExp
	boolean isVariable
	Integer max
	String encoding
	String[] constantReads
}

// an iterator of OCL on a collection, its argument
class IteratorExp extends CompositeExp {
	// java.util.function.Function from an element to an Expression
	JavaObject body
	// whether the elements given to the function are expressions, which is the case of the numbers, instead of objects
	boolean isOnExpressions
}

// in the simple constraints: a collection, whose arguments are elements, or collections of elements
class ElementsExp extends CompositeExp {
	boolean isOrdered
	// as in VariableExp
	boolean ^isSet
}

// in the simple constraints: a number that a solver computes, given to the function of an IteratorExp
class ElementExp extends Expression {
	JavaObject value
}

class ConstantExp extends Expression {}

class DoubleExp extends ConstantExp {
	double value
}

class IntExp extends ConstantExp {
	int value
}

enum StrengthLevel {
	REQUIRED
	STRONG
	MEDIUM
	WEAK
}

class Strength {
	double weight
	StrengthLevel strength
}

//type EJavaObject<E> wraps java.util.function.Predicate
type JavaObject wraps Object
`;

/** SVG.ecore, of fr.eseo.atlc2tcsvg */
export const SVG = `
<?xml version="1.0" encoding="UTF-8"?>
<ecore:EPackage
    xmi:version="2.0"
    xmlns:xmi="http://www.omg.org/XMI"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xmlns:ecore="http://www.eclipse.org/emf/2002/Ecore"
    name="SVG"
    nsURI="SVG&amp;Geometry"
    nsPrefix="svg">
  <eAnnotations
      source="http://www.eclipse.org/OCL/Import">
    <details
        key="ecore"
        value="http://www.eclipse.org/emf/2002/Ecore"/>
  </eAnnotations>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Element"
      abstract="true">
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="class"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="movable"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EJavaObject"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="mouseTransparent"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="actions"
        ordered="false"
        upperBound="-1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Group"
      eSuperTypes="#//Element">
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="children"
        upperBound="-1"
        eType="#//Element"
        containment="true"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="content"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="ClipPath"
      eSuperTypes="#//Element">
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="children"
        upperBound="-1"
        eType="#//Element"
        containment="true"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Pattern"
      eSuperTypes="#//Element">
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="children"
        upperBound="-1"
        eType="#//Element"
        containment="true"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="width"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="height"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="patternUnits"
        lowerBound="0"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Rectangle"
      eSuperTypes="#//Element">
    <eOperations
        name="enlarge"
        eType="#//Rectangle">
      <eParameters
          name="size"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="enlarge"
        eType="#//Rectangle">
      <eParameters
          name="width"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="height"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="enlarge"
        eType="#//Rectangle">
      <eParameters
          name="left"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="top"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="right"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="bottom"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="mustContain"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="contained"
          eType="#//Rectangle"/>
    </eOperations>
    <eOperations
        name="mustContain"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="contained"
          eType="#//Point"/>
    </eOperations>
    <eOperations
        name="mustContainX"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="x"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="mustContainY"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="y"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="width"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="height"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="center"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="top"
        eType="#//Line"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="right"
        eType="#//Line"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="bottom"
        eType="#//Line"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="left"
        eType="#//Line"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="x"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="y"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="bottomLeft"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="bottomRight"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="topLeft"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="topRight"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="fill"
        lowerBound="0"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="stroke"
        lowerBound="0"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="display"
        lowerBound="0"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Text"
      eSuperTypes="#//Rectangle">
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="text"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="content"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="font-size"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Line"
      eSuperTypes="#//Element">
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="p1"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="p2"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="center"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="x1"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="x2"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="y1"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="y2"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="display"
        lowerBound="0"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="stroke"
        lowerBound="0"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Point">
    <eOperations
        name="dy"
        eType="#//Point">
      <eParameters
          name="value"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="dx"
        eType="#//Point">
      <eParameters
          name="value"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="plus"
        eType="#//Point">
      <eParameters
          name="x"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="y"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="onSegment"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="segment"
          eType="#//Line"/>
    </eOperations>
    <eOperations
        name="stay"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="strength"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EString"/>
    </eOperations>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="x"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="y"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Circle"
      eSuperTypes="#//Element">
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="r"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="center"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="topLeft"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="top"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="topRight"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="right"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="bottomRight"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="bottom"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="bottomLeft"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="left"
        eType="#//Point"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="cx"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eStructuralFeatures
        xsi:type="ecore:EAttribute"
        name="cy"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"
        defaultValueLiteral="0"/>
    <eOperations
        name="boundingRect"
        lowerBound="1"
        eType="#//Rectangle"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Polygon"
      eSuperTypes="#//Element">
    <eOperations
        name="pointEq"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="index"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EInt"/>
      <eParameters
          name="point"
          eType="#//Point"/>
    </eOperations>
    <eOperations
        name="pointEq"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="index"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EInt"/>
      <eParameters
          name="x"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="y"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="constrainTEllipse"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="x"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="y"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="size"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="interFociX"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="interFociY"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eOperations
        name="constrainTEllipse"
        lowerBound="1"
        eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EBoolean">
      <eParameters
          name="x"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="y"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="size"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
      <eParameters
          name="interFociX"
          lowerBound="1"
          eType="ecore:EDataType http://www.eclipse.org/emf/2002/Ecore#//EDouble"/>
    </eOperations>
    <eStructuralFeatures
        xsi:type="ecore:EReference"
        name="center"
        eType="#//Point"/>
  </eClassifiers>
  <eClassifiers
      xsi:type="ecore:EClass"
      name="Title"/>
</ecore:EPackage>
`;
