import { describe, it, expect } from 'vitest';

import UmlModdle from '../lib/moddle/index.js';

import MessageLayouter, { getEndX } from '../lib/sequence/modeling/MessageLayouter.js';

import {
  GUARD_HEIGHT,
  GUARD_INDENT,
  GUARD_TOP,
  MESSAGE_MARGIN,
  OPERATOR_TAB_HEIGHT,
  getTabWidth
} from '../lib/sequence/util/ElementUtil.js';

import { LABEL_DISTANCE } from '../lib/core/util/GeometryUtil.js';

const LABEL_HEIGHT = 15;


describe('sequence/modeling - MessageLayouter', function() {

  const moddle = new UmlModdle();

  /**
   * Operands of a frame, top to bottom, each with its bounds and guard, if any.
   */
  function frame(operator, ...operands) {
    const fragment = { businessObject: moddle.create('uml:CombinedFragment', { interactionOperator: operator }), children: [] };

    operands.forEach(([ bounds, guard ]) => {
      const businessObject = moddle.create('uml:InteractionOperand', guard ? {
        guard: moddle.create('uml:InteractionConstraint', {
          specification: moddle.create('uml:OpaqueExpression', { body: [ guard ] })
        })
      } : {});

      fragment.children.push({ ...bounds, businessObject, parent: fragment });
    });

    return fragment.children;
  }

  function message(name) {
    return { businessObject: moddle.create('uml:Message', name ? { name } : {}) };
  }

  function layouter(operands) {
    const elementRegistry = { filter: fn => operands.filter(fn) };
    const textRenderer = {
      getExternalLabelBounds: () => ({ x: 0, y: 0, width: 50, height: LABEL_HEIGHT }),
      getTextDimensions: () => ({ width: GUARD_WIDTH, height: 15 })
    };

    return new MessageLayouter(elementRegistry, textRenderer);
  }

  const GUARD_WIDTH = 60;

  // the tab of an alt, the guard beside it
  const HEAD_RIGHT = getTabWidth('alt') + GUARD_INDENT + GUARD_WIDTH;

  const BELOW_GUARD = GUARD_TOP + GUARD_HEIGHT;

  const BELOW_NAME = LABEL_HEIGHT + LABEL_DISTANCE;


  it('should move a named message spanning the guard and its name below the guard', function() {
    const layout = layouter(frame('alt', [ { x: 0, y: 100, width: 400, height: 200 }, 'x > 0' ]));

    expect(layout._belowOperandTops(message('m'), 110, 50, 250)).toBe(100 + BELOW_GUARD + BELOW_NAME);
  });

  it('should move a message without a name spanning the guard below the guard', function() {
    const layout = layouter(frame('alt', [ { x: 0, y: 100, width: 400, height: 200 }, 'x > 0' ]));

    expect(layout._belowOperandTops(message(), 100, 50, 250)).toBe(100 + BELOW_GUARD + MESSAGE_MARGIN);
  });

  it('should move a self message below the guard by a margin, its name being beside it', function() {
    const layout = layouter(frame('alt', [ { x: 0, y: 100, width: 400, height: 200 }, 'x > 0' ]));

    expect(layout._belowOperandTops(message('m'), 110, 50, 50, false)).toBe(100 + BELOW_GUARD + MESSAGE_MARGIN);
  });

  it('should keep messages beside the guard below the border only', function() {
    const layout = layouter(frame('alt', [ { x: 0, y: 100, width: 400, height: 200 }, 'x > 0' ]));

    expect(layout._belowOperandTops(message('m'), 105, HEAD_RIGHT + 10, 350)).toBe(100 + BELOW_NAME);
    expect(layout._belowOperandTops(message('m'), 105, 300, 300, false)).toBe(100 + MESSAGE_MARGIN);
  });

  it('should keep messages clear of operand tops where they are', function() {
    const layout = layouter(frame('alt', [ { x: 0, y: 100, width: 400, height: 200 }, 'x > 0' ]));

    expect(layout._belowOperandTops(message('m'), 90, 50, 250)).toBe(90);
    expect(layout._belowOperandTops(message('m'), 180, 50, 250)).toBe(180);
  });

  it('should keep messages below the operator tab of a frame without guard', function() {
    const layout = layouter(frame('loop', [ { x: 0, y: 100, width: 400, height: 200 } ]));

    expect(layout._belowOperandTops(message(), 100, 10, 250)).toBe(100 + OPERATOR_TAB_HEIGHT + MESSAGE_MARGIN);
    expect(layout._belowOperandTops(message(), 100, 100, 250)).toBe(100 + MESSAGE_MARGIN);
  });

  it('should keep messages below the separator of an operand without guard', function() {
    const layout = layouter(frame('alt',
      [ { x: 0, y: 100, width: 400, height: 100 }, 'x > 0' ],
      [ { x: 0, y: 200, width: 400, height: 100 } ]
    ));

    expect(layout._belowOperandTops(message('m'), 205, 50, 250)).toBe(200 + BELOW_NAME);
  });

  it('should ignore operands the message leaves', function() {
    const layout = layouter(frame('alt', [ { x: 100, y: 100, width: 100, height: 200 }, 'x > 0' ]));

    expect(layout._belowOperandTops(message('m'), 110, 50, 250)).toBe(110);
  });

  it('should ignore operands too small to hold the message below their top', function() {
    const layout = layouter(frame('alt', [ { x: 0, y: 100, width: 400, height: 30 }, 'x > 0' ]));

    expect(layout._belowOperandTops(message('m'), 110, 50, 250)).toBe(110);
  });

  it('should move a message below the guards of nested operands', function() {
    const inner = BELOW_GUARD + BELOW_NAME;

    const layout = layouter([
      ...frame('alt', [ { x: 0, y: 100, width: 400, height: 300 }, 'outer' ]),
      ...frame('alt', [ { x: 20, y: 100 + inner - 10, width: 360, height: 200 }, 'inner' ])
    ]);

    expect(layout._belowOperandTops(message('m'), 110, 50, 250)).toBe(100 + inner - 10 + inner);
  });

  describe('activation bars', function() {

    function lifeline(x, bars = []) {
      const shape = { x, y: 0, width: 100, height: 600, businessObject: moddle.create('uml:Lifeline'), children: [] };

      bars.forEach(([ y, height ]) => {
        shape.children.push({
          x: x + 44, y, width: 12, height,
          businessObject: moddle.create('uml:BehaviorExecutionSpecification'),
          parent: shape
        });
      });

      return shape;
    }

    function connection(source, target, waypoints) {
      return { ...message('m'), source, target, waypoints };
    }


    it('should end at the dashed line where no bar covers the height', function() {
      const shape = lifeline(0, [ [ 100, 50 ] ]);

      expect(getEndX(shape, 200, 500)).toBe(50);
    });

    it('should end at the side of a bar facing the other end', function() {
      const shape = lifeline(0, [ [ 100, 50 ] ]);

      expect(getEndX(shape, 120, 500)).toBe(56);
      expect(getEndX(shape, 120, -500)).toBe(44);
    });

    it('should end at a bar covering the height at its start or finish', function() {
      const shape = lifeline(0, [ [ 100, 50 ] ]);

      expect(getEndX(shape, 100, 500)).toBe(56);
      expect(getEndX(shape, 150, 500)).toBe(56);
    });

    it('should end at a bar also when attached to the lifeline', function() {
      const left = lifeline(0, [ [ 100, 100 ] ]);
      const right = lifeline(300, [ [ 120, 50 ] ]);

      const waypoints = layouter([]).layoutConnection(connection(left, right, [ { x: 50, y: 130 }, { x: 350, y: 130 } ]));

      expect(waypoints).toEqual([ { x: 56, y: 130 }, { x: 344, y: 130 } ]);
    });

    it('should end at a bar when attached to the bar', function() {
      const left = lifeline(0, [ [ 100, 100 ] ]);
      const right = lifeline(300);

      const waypoints = layouter([]).layoutConnection(connection(right, left.children[0], [ { x: 350, y: 130 }, { x: 50, y: 130 } ]));

      expect(waypoints).toEqual([ { x: 350, y: 130 }, { x: 56, y: 130 } ]);
    });

    it('should start and end a self message at the right side of a bar, keeping its width', function() {
      const shape = lifeline(0, [ [ 100, 100 ] ]);

      const waypoints = layouter([]).layoutConnection(connection(shape, shape, [
        { x: 50, y: 120 }, { x: 90, y: 120 }, { x: 90, y: 140 }, { x: 50, y: 140 }
      ]));

      expect(waypoints).toEqual([ { x: 56, y: 120 }, { x: 90, y: 120 }, { x: 90, y: 140 }, { x: 56, y: 140 } ]);
    });

  });

});
