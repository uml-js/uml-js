import { describe, it, expect } from 'vitest';

import UmlModdle from '../lib/moddle/index.js';

import {
  getCompartmentAt,
  getContentHeight,
  getNameHeight,
  getShapeHeight,
  isCollapsedHeight
} from '../lib/class/util/CompartmentUtil.js';

import { getPackage, isClassifier } from '../lib/class/util/ElementUtil.js';

import {
  getClassifierDis,
  getCollapsedStates,
  getDetailView,
  getDiagram,
  getModelClassifiers,
  getRelationships,
  isShownElsewhere
} from '../lib/class/util/ShapeUtil.js';


describe('class - collapsed classifiers and detail diagrams', function() {

  const moddle = new UmlModdle();

  function createModel() {
    const model = moddle.create('uml:Model', { id: 'Model' });
    const account = moddle.create('uml:Class', { id: 'Account', name: 'Account' });
    const auditable = moddle.create('uml:Interface', { id: 'Auditable', name: 'Auditable' });

    account.set('ownedAttribute', [ moddle.create('uml:Property', { name: 'number' }) ]);

    model.set('packagedElement', [ account, auditable ]);
    account.$parent = model;
    auditable.$parent = model;

    return { model, account, auditable };
  }

  function createDiagram(element, shapes) {
    const diagram = moddle.create('umldi:UMLClassDiagram', { modelElement: [ element ] });

    for (const [ bo, height ] of shapes) {
      const shape = moddle.create('umldi:UMLClassifierShape', {
        modelElement: [ bo ],
        bounds: moddle.create('dc:Bounds', { x: 0, y: 0, width: 160, height })
      });

      shape.$parent = diagram;
      diagram.get('ownedElement').push(shape);
    }

    return diagram;
  }


  it('should tell collapsed boxes by their height', function() {
    const { account, auditable } = createModel();

    // name, attributes, operations
    expect(getNameHeight(account)).toBe(28);
    expect(getContentHeight(account)).toBe(28 + 28 + 12);

    // the keyword is part of the name
    expect(getNameHeight(auditable)).toBe(44);

    expect(isCollapsedHeight(account, 28)).toBe(true);
    expect(isCollapsedHeight(account, getContentHeight(account))).toBe(false);

    // without members, an expanded class still shows two empty compartments
    expect(isCollapsedHeight(auditable, getContentHeight(auditable))).toBe(false);

    expect(getShapeHeight(account, true)).toBe(28);
    expect(getShapeHeight(account, false)).toBe(68);
  });

  it('should edit the name only of collapsed boxes', function() {
    const { account } = createModel();

    expect(getCompartmentAt(account, 40)).toBe('attributes');
    expect(getCompartmentAt(account, 60)).toBe('operations');

    expect(getCompartmentAt(account, 40, 28)).toBe('name');
    expect(getCompartmentAt(account, 10, 28)).toBe('name');
  });

  it('should add to the package of the classifier a detail diagram is of', function() {
    const { model, account } = createModel();

    expect(getPackage(model)).toBe(model);
    expect(getPackage(account)).toBe(model);
  });

  it('should not take the root of a detail diagram for a classifier', function() {
    const { account } = createModel();

    const diagram = createDiagram(account, []);

    expect(isClassifier({ businessObject: account, di: diagram })).toBe(false);
    expect(isClassifier({ businessObject: account, di: diagram.get('ownedElement')[0] })).toBe(true);
    expect(isClassifier(account)).toBe(true);
  });

  it('should find the boxes of a classifier in all diagrams', function() {
    const { model, account, auditable } = createModel();

    const overview = createDiagram(model, [ [ account, 28 ], [ auditable, 56 ] ]);
    const detail = createDiagram(account, [ [ account, 68 ] ]);

    const dis = getClassifierDis([ overview, detail ], account);

    expect(dis).toHaveLength(2);
    expect(dis.map(getDiagram)).toEqual([ overview, detail ]);

    expect([ ...getCollapsedStates([ overview, detail ], account).values() ]).toEqual([ true, false ]);

    const views = [
      { type: 'class', element: overview },
      { type: 'class', element: detail }
    ];

    expect(getDetailView({ getViews: () => views }, account)).toBe(views[1]);
    expect(getDetailView({ getViews: () => views }, auditable)).toBe(undefined);
  });

  it('should tell whether a classifier is shown in another diagram', function() {
    const { model, account, auditable } = createModel();

    const overview = createDiagram(model, [ [ account, 28 ], [ auditable, 56 ] ]);
    const detail = createDiagram(account, [ [ account, 68 ] ]);

    const [ overviewAccount, overviewAuditable ] = overview.get('ownedElement');

    expect(isShownElsewhere([ overview, detail ], account, overviewAccount)).toBe(true);
    expect(isShownElsewhere([ overview, detail ], auditable, overviewAuditable)).toBe(false);
  });

  it('should find the relationships of a classifier in the model', function() {
    const { model, account, auditable } = createModel();

    const customer = moddle.create('uml:Class', { id: 'Customer', name: 'Customer' });

    const realization = moddle.create('uml:InterfaceRealization', { contract: auditable });

    account.get('interfaceRealization').push(realization);
    realization.$parent = account;

    const ends = [ account, customer ].map(type => moddle.create('uml:Property', { type }));
    const association = moddle.create('uml:Association', { ownedEnd: ends, memberEnd: ends });

    model.get('packagedElement').push(customer, association);
    customer.$parent = model;
    association.$parent = model;

    expect(getModelClassifiers(model)).toEqual([ account, auditable, customer ]);

    expect(getRelationships(account).map(({ relationship, source, target }) => [ relationship, source, target ])).toEqual([
      [ realization, account, auditable ],
      [ association, account, customer ]
    ]);

    expect(getRelationships(customer).map(({ relationship }) => relationship)).toEqual([ association ]);
  });
});
