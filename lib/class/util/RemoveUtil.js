import { is } from '../../core/util/ModelUtil.js';

import { replaceReferences, revertReferences } from '../../core/util/ReferenceUtil.js';

import { getModel, getRelationships, isShownElsewhere } from './ShapeUtil.js';


/**
 * Remove from the model what a deleted class diagram showed and no other diagram shows:
 * classifiers, with their relationships, and relationships. References to the removed
 * classifiers, e.g. attribute types, are kept as primitive types of the same name, as
 * when the last box of a classifier is removed (see DeleteClassifierBehavior).
 *
 * @param {ModdleElement} diagram the deleted diagram, no longer among the diagrams
 * @param {ModdleElement[]} diagrams the diagrams left
 * @param {UmlModdle} moddle
 *
 * @return {Function} restoring what was removed
 */
export function removeShownNowhere(diagram, diagrams, moddle) {
  const shown = [];

  const visit = owner => owner.get('ownedElement').forEach(di => {
    if (!is(di, 'umldi:UMLLabel') && (is(di, 'umldi:UMLShape') || is(di, 'umldi:UMLEdge'))) {
      const element = di.get('modelElement')[0];

      if (element && !shown.includes(element)) {
        shown.push(element);
      }
    }

    visit(di);
  });

  visit(diagram);

  // the model element of the diagram is shown, too, e.g. the classifier of a detail diagram
  const [ root ] = diagram.get('modelElement');

  if (isClassifier(root) && !shown.includes(root)) {
    shown.push(root);
  }

  const unshown = shown.filter(element => element.$parent && !isShownElsewhere(diagrams, element));

  const classifiers = unshown.filter(isClassifier);

  const relationships = new Set([
    ...unshown.filter(element => !isClassifier(element)),
    ...classifiers.flatMap(classifier => getRelationships(classifier).map(({ relationship }) => relationship))
  ]);

  const removals = [];

  // relationships first, those owned by removed classifiers go along with them
  for (const relationship of relationships) {
    if (relationship.$parent && !classifiers.includes(relationship.$parent)) {
      removals.push(remove(relationship));
    }
  }

  const owners = new Map(classifiers.map(classifier => [ classifier, classifier.$parent ]));

  classifiers.forEach(classifier => removals.push(remove(classifier)));

  // references to removed classifiers, e.g. attribute types
  const unreferences = classifiers.map(classifier => unreference(classifier, owners.get(classifier), moddle));

  return function restore() {
    unreferences.reverse().forEach(undo => undo());

    removals.reverse().forEach(({ element, owner, property, index }) => {
      owner.get(property).splice(index, 0, element);
      element.$parent = owner;
    });
  };
}


function isClassifier(element) {
  return [ 'uml:Class', 'uml:Interface', 'uml:Enumeration' ].some(type => is(element, type));
}

function remove(element) {
  const owner = element.$parent;

  const property = owner.$descriptor.properties.find(property => {
    return !property.isReference && property.isMany && owner.get(property.name).includes(element);
  }).name;

  const collection = owner.get(property);
  const index = collection.indexOf(element);

  collection.splice(index, 1);
  element.$parent = null;

  return { element, owner, property, index };
}

/**
 * @return {Function} undoing
 */
function unreference(classifier, pkg, moddle) {
  const model = getModel(pkg);

  let id = `${ classifier.id }_type`;

  for (let i = 2; findById(model, id); i++) {
    id = `${ classifier.id }_type_${ i }`;
  }

  const primitive = moddle.create('uml:PrimitiveType', { id, name: classifier.name });

  const references = replaceReferences(model, classifier, primitive);

  if (references.length) {
    primitive.$parent = pkg;
    pkg.get('packagedElement').push(primitive);
  }

  return () => {
    revertReferences(references);

    const packaged = pkg.get('packagedElement');

    if (packaged.includes(primitive)) {
      packaged.splice(packaged.indexOf(primitive), 1);
      primitive.$parent = null;
    }
  };
}

function findById(element, id) {
  if (element.id === id) {
    return element;
  }

  const children = element.$descriptor.propertiesByName.packagedElement ? element.get('packagedElement') : [];

  return children.find(child => findById(child, id));
}
