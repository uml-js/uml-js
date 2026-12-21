import inherits from 'inherits-browser';

import UmlElementFactory from '../../core/modeling/UmlElementFactory.js';

import { DEFAULT_WIDTH } from '../util/ElementUtil.js';

import { getContentHeight } from '../util/CompartmentUtil.js';


/**
 * Creates class diagram elements.
 *
 * @example
 *
 * elementFactory.createShape({ type: 'uml:Class', name: 'Account' });
 */
export default function ElementFactory(umlFactory, elementRegistry) {
  UmlElementFactory.call(this, umlFactory);

  this._elementRegistry = elementRegistry;
}

inherits(ElementFactory, UmlElementFactory);

ElementFactory.$inject = [ 'umlFactory', 'elementRegistry' ];

/**
 * Model elements shown more than once in a diagram, e.g. the classifier of a
 * detail diagram, its root, are told apart by their diagram elements.
 */
ElementFactory.prototype.getElementId = function(elementType, bo, di) {
  return this._elementRegistry.get(bo.id) ? di.id : bo.id;
};

ElementFactory.prototype.getDiShapeType = function() {
  return 'umldi:UMLClassifierShape';
};

ElementFactory.prototype.getDefaultSize = function(bo) {
  return {
    width: DEFAULT_WIDTH,
    height: getContentHeight(bo)
  };
};
