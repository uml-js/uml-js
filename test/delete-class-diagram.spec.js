// @vitest-environment jsdom

import { describe, it, expect } from 'vitest';

import UmlModdle from '../lib/moddle/index.js';

import { UmlModeler } from '../lib/uml.js';

import bankXML from '../examples/class/bank.uml?raw';


/**
 * A modeler that reads and saves documents without showing them, as showing a
 * diagram needs a browser.
 */
class HeadlessModeler extends UmlModeler {
  async open() {
    return { warnings: [] };
  }
}


describe('Manager#deleteView - class diagrams', function() {

  async function read() {
    const modeler = new HeadlessModeler();

    await modeler.importXML(bankXML);

    const model = modeler._document.contents.find(content => content.$type === 'uml:Model');

    const byId = id => model.packagedElement.find(element => element.id === id);

    return { modeler, model, byId };
  }

  // a detail diagram of Account, showing it and SavingsAccount with the generalization between them
  function addDetailDiagram(modeler, byId) {
    const moddle = modeler.getModdle();

    const account = byId('Account');
    const savings = byId('Savings');

    const shape = (element, y) => moddle.create('umldi:UMLClassifierShape', {
      id: `${ element.id }_detail`,
      modelElement: [ element ],
      bounds: moddle.create('dc:Bounds', { x: 100, y, width: 160, height: 28 })
    });

    const accountShape = shape(account, 100);
    const savingsShape = shape(savings, 300);

    const generalization = savings.get('generalization')[0];

    const edge = moddle.create('umldi:UMLEdge', {
      id: 'generalization_detail',
      modelElement: [ generalization ],
      source: savingsShape,
      target: accountShape,
      waypoint: [ moddle.create('dc:Point', { x: 180, y: 300 }), moddle.create('dc:Point', { x: 180, y: 128 }) ]
    });

    const diagram = moddle.create('umldi:UMLClassDiagram', {
      id: 'Account_detail',
      name: 'Account',
      modelElement: [ account ],
      ownedElement: [ accountShape, savingsShape, edge ]
    });

    diagram.get('ownedElement').forEach(di => di.$parent = diagram);

    return modeler._addView(diagram);
  }

  // what deleting a view does, without the command stack of a viewer; returns its undo
  function deleteView(modeler, view) {
    const removed = modeler._removeView(view);

    modeler._noteDeletedElement(view);

    const restoreModel = modeler._removeShownNowhere(view);

    return () => {
      restoreModel();
      modeler._restoreView(view, removed);
    };
  }

  async function save(modeler) {
    const { xml } = await modeler.saveXML();

    const { warnings } = await new UmlModdle().fromXML(xml);

    expect(warnings).toEqual([]);

    return xml;
  }


  it('should remove what no other diagram shows', async function() {
    const { modeler, model, byId } = await read();

    addDetailDiagram(modeler, byId);

    // Account refers to Customer, which goes
    const owner = modeler.getModdle().create('uml:Property', { id: 'owner', name: 'owner', type: byId('Customer') });

    owner.$parent = byId('Account');
    byId('Account').get('ownedAttribute').push(owner);

    const [ overview ] = modeler.getViews();

    deleteView(modeler, overview);

    const names = model.packagedElement.map(element => element.name);

    // shown in the detail diagram
    expect(names).toContain('Account');
    expect(names).toContain('SavingsAccount');
    expect(byId('Savings').get('generalization')).toHaveLength(1);

    // shown nowhere
    expect(names).not.toContain('Bank');
    expect(names).not.toContain('CheckingAccount');
    expect(byId('owns')).toBe(undefined);
    expect(byId('Account').get('interfaceRealization')).toHaveLength(0);

    // a reference to a removed classifier, kept as a primitive type
    expect(names.filter(name => name === 'Customer')).toHaveLength(1);
    expect(owner.type.$type).toBe('uml:PrimitiveType');
    expect(owner.type.name).toBe('Customer');

    await save(modeler);
  });


  it('should restore the model when undone', async function() {
    const { modeler, byId } = await read();

    addDetailDiagram(modeler, byId);

    const original = await save(modeler);

    const undo = deleteView(modeler, modeler.getViews()[0]);

    expect(await save(modeler)).not.toBe(original);

    undo();

    expect(await save(modeler)).toBe(original);
  });


  it('should remove the classifier of a detail diagram shown nowhere else', async function() {
    const { modeler, model, byId } = await read();

    const detail = addDetailDiagram(modeler, byId);

    deleteView(modeler, modeler.getViews()[0]);
    deleteView(modeler, detail);

    expect(model.packagedElement.filter(element => element.$type !== 'uml:PrimitiveType')).toEqual([]);

    await save(modeler);
  });
});
