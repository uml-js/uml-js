import { getRelationships } from '../../util/ShapeUtil.js';


/**
 * Removes the relationships of a classifier removed from the model from the model
 * too, e.g. associations to it, which could otherwise not be shown or reached.
 */
export default function RemoveRelationshipsHandler() {}

RemoveRelationshipsHandler.prototype.execute = function(context) {
  const { classifier } = context;

  // collected once, so re-doing removes the same relationships
  if (!context.removed) {
    const relationships = classifier.$parent ? [] : getRelationships(classifier).map(({ relationship }) => relationship);

    // those it owns, e.g. its generalizations, go along with it
    context.removed = relationships.filter(relationship => relationship.$parent && relationship.$parent !== classifier).map(relationship => {
      const owner = relationship.$parent;
      const property = getOwningProperty(owner, relationship);

      return { relationship, owner, property };
    });
  }

  for (const removal of context.removed) {
    const collection = removal.owner.get(removal.property);

    removal.index = collection.indexOf(removal.relationship);
    collection.splice(removal.index, 1);
    removal.relationship.$parent = null;
  }

  return [];
};

RemoveRelationshipsHandler.prototype.revert = function(context) {
  for (const { relationship, owner, property, index } of [ ...context.removed ].reverse()) {
    owner.get(property).splice(index, 0, relationship);
    relationship.$parent = owner;
  }

  return [];
};


function getOwningProperty(owner, element) {
  return owner.$descriptor.properties.find(property => {
    return !property.isReference && property.isMany && owner.get(property.name).includes(element);
  }).name;
}
