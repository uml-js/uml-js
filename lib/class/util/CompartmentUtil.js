import { is } from '../../core/util/ModelUtil.js';

import { getKeyword, isClassifier } from './ElementUtil.js';

import {
  formatAttribute,
  formatOperation
} from './MemberUtil.js';

export const LINE_HEIGHT = 16;
export const PADDING = 6;

// left of members, around names
export const PADDING_X = 8;


/**
 * The compartments of a classifier box: the name (with keyword), then
 * attributes and operations, for enumerations the literals instead.
 *
 * @param {ModdleElement} bo
 *
 * @return {Array<{ id: string, lines: string[], height: number }>}
 */
export function getCompartments(bo) {
  const keyword = getKeyword(bo);

  const nameLines = [ ...(keyword ? [ `«${ keyword }»` ] : []), bo.name || '' ];

  const compartments = [
    { id: 'name', lines: nameLines }
  ];

  if (is(bo, 'uml:Enumeration')) {
    compartments.push({ id: 'literals', lines: bo.get('ownedLiteral').map(literal => literal.name || '') });
  } else {
    compartments.push({ id: 'attributes', lines: getAttributes(bo).map(attribute => formatAttribute(getAttributeData(attribute))) });
    compartments.push({ id: 'operations', lines: bo.get('ownedOperation').map(operation => formatOperation(getOperationData(operation))) });
  }

  let y = 0;

  return compartments.map(compartment => {
    const height = PADDING * 2 + compartment.lines.length * LINE_HEIGHT;
    const result = { ...compartment, y, height };

    y += height;

    return result;
  });
}

/**
 * @param {ModdleElement} bo
 *
 * @return {number} the height of a classifier box showing all members
 */
export function getContentHeight(bo) {
  return getCompartments(bo).reduce((height, compartment) => height + compartment.height, 0);
}

/**
 * @param {ModdleElement} bo
 *
 * @return {number} the height of a classifier box showing its name only, its compartments of members suppressed
 */
export function getNameHeight(bo) {
  return getCompartments(bo)[0].height;
}

/**
 * Whether a classifier box is collapsed: its compartments of members are suppressed
 * (UML 2.5.1, 9.2.4), so that it shows its name only. Collapsed boxes are as high
 * as their name; boxes showing members, even none, are higher by at least the
 * padding of an empty compartment.
 *
 * @param {ModdleElement} bo
 * @param {number} height of the box
 *
 * @return {boolean}
 */
export function isCollapsedHeight(bo, height) {
  return height < getNameHeight(bo) + PADDING;
}

/**
 * @param {Shape} element
 *
 * @return {boolean} whether the element is a classifier box showing its name only
 */
export function isCollapsed(element) {
  return isClassifier(element) && isCollapsedHeight(element.businessObject, element.height);
}

/**
 * @param {ModdleElement} bo
 * @param {boolean} collapsed
 *
 * @return {number} the height of a classifier box, collapsed or showing all members
 */
export function getShapeHeight(bo, collapsed) {
  return collapsed ? getNameHeight(bo) : getContentHeight(bo);
}

/**
 * @param {ModdleElement} bo
 * @param {TextRenderer} textRenderer
 * @param {boolean} [collapsed=false] whether the box shows its name only
 *
 * @return {number} the width of a classifier box showing all members on one line each
 */
export function getContentWidth(bo, textRenderer, collapsed = false) {
  let width = 0;

  for (const compartment of getCompartments(bo).slice(0, collapsed ? 1 : undefined)) {
    compartment.lines.forEach((line, index) => {
      const isName = compartment.id === 'name' && index === compartment.lines.length - 1;

      width = Math.max(width, textRenderer.getTextWidth(line, isName ? { fontWeight: 'bold' } : {}) + 2 * PADDING_X);
    });
  }

  return width;
}

/**
 * @param {ModdleElement} bo
 * @param {number} y relative to the box
 * @param {number} [height] of the box, which shows the compartments starting above it
 *
 * @return {string} the ID of the compartment at the given position
 */
export function getCompartmentAt(bo, y, height = Infinity) {
  const compartments = getCompartments(bo).filter(compartment => compartment.y < height);

  const compartment = compartments.find(c => y >= c.y && y < c.y + c.height);

  return (compartment || compartments[compartments.length - 1]).id;
}

/**
 * Attributes shown in the attributes compartment: owned attributes
 * which are not ends of associations (those are shown at the line).
 */
export function getAttributes(bo) {
  return bo.get('ownedAttribute').filter(attribute => !attribute.association);
}


// model to notation //////////

export function getAttributeData(property) {
  return {
    visibility: property.visibility,
    isDerived: !!property.isDerived,
    name: property.name,
    type: property.type && property.type.name,
    multiplicity: getMultiplicity(property),
    defaultValue: getValueText(property.defaultValue)
  };
}

export function getOperationData(operation) {
  const parameters = operation.get('ownedParameter');
  const result = parameters.find(parameter => parameter.direction === 'return');

  return {
    visibility: operation.visibility,
    name: operation.name,
    parameters: parameters.filter(parameter => parameter !== result).map(parameter => ({
      direction: parameter.direction,
      name: parameter.name,
      type: parameter.type && parameter.type.name,
      multiplicity: getMultiplicity(parameter)
    })),
    type: result && result.type && result.type.name
  };
}

export function getEndData(property) {
  return {
    visibility: property.visibility,
    name: property.name,
    multiplicity: getMultiplicity(property)
  };
}

/**
 * @param {ModdleElement} property an association end
 *
 * @return {Array<{ name, type }>} the qualifiers of the end
 */
export function getQualifierData(property) {
  return property.get('qualifier').map(qualifier => ({
    name: qualifier.name,
    type: qualifier.type && qualifier.type.name
  }));
}

/**
 * @return {{ lower: number, upper: number|'*' }|null}
 */
export function getMultiplicity(element) {
  const lower = element.lowerValue, upper = element.upperValue;

  if (!lower && !upper) {
    return null;
  }

  const upperValue = upper ? (upper.value === '*' || upper.value === -1 ? '*' : parseInt(upper.value, 10)) : 1;
  const lowerValue = lower ? (lower.value || 0) : upperValue === '*' ? 0 : upperValue;

  return { lower: lowerValue, upper: upperValue };
}

function getValueText(value) {
  if (!value) {
    return undefined;
  }

  if (is(value, 'uml:OpaqueExpression')) {
    return value.get('body')[0];
  }

  return value.value !== undefined ? String(value.value) : undefined;
}
