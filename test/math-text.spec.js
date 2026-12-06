import { afterEach, describe, it, expect, vi } from 'vitest';

import { parse } from '../lib/core/draw/MathText.js';

function runs(text) {
  return parse(text)[0].map(run => (run.math ? `M(${ run.text })` : run.text)).join('|');
}


describe('core - MathText', function() {

  it('should detect math', function() {
    expect(runs('$\\sqrt{x}$')).toBe('M(\\sqrt{x})');
    expect(runs('close [$n \\geq 3$] / beep')).toBe('close [|M(n \\geq 3)|] / beep');
    expect(runs('$a$ and $b$')).toBe('M(a)| and |M(b)');
  });

  it('should keep prices as text', function() {
    expect(runs('500$, to 1000$')).toBe('500$, to 1000$');
    expect(runs('costs $5 and $10')).toBe('costs $5 and $10');
    expect(runs('from 5$ to 10$')).toBe('from 5$ to 10$');
  });

  it('should prefer the inner pair', function() {
    expect(runs('from $5 to $x$')).toBe('from $5 to |M(x)');
  });

  it('should handle escaped dollar signs', function() {
    expect(runs('costs \\$5')).toBe('costs $5');
    expect(runs('$a \\$ b$')).toBe('M(a \\$ b)');
  });

  it('should keep lone dollar signs as text', function() {
    expect(runs('a $ b')).toBe('a $ b');
    expect(runs('$')).toBe('$');
    expect(runs('$$')).toBe('$$');
  });



  describe('whenMathReady', function() {

    // MathText keeps whether MathJax is loaded in module state, so each test gets a fresh module
    async function freshMathText() {
      vi.resetModules();

      return import('../lib/core/draw/MathText.js');
    }

    // whether the promise settles within a few microtasks, without waiting for anything to load
    async function isSettled(promise) {
      let settled = false;

      promise.then(() => settled = true);

      for (let i = 0; i < 3; i++) {
        await Promise.resolve();
      }

      return settled;
    }

    afterEach(function() {
      vi.doUnmock('../lib/core/draw/mathjax.js');
    });

    it('should resolve right away if math was not requested', async function() {
      const { whenMathReady, isMathReady } = await freshMathText();

      expect(await isSettled(whenMathReady())).toBe(true);
      expect(isMathReady()).toBe(false);
    });

    it('should resolve once MathJax is loaded', async function() {
      const { loadMath, whenMathReady, isMathReady } = await freshMathText();

      loadMath();

      const ready = whenMathReady();

      expect(await isSettled(ready)).toBe(false);
      expect(isMathReady()).toBe(false);

      await ready;

      expect(isMathReady()).toBe(true);
    });

    it('should resolve if MathJax fails to load', async function() {
      vi.doMock('../lib/core/draw/mathjax.js', () => {
        throw new Error('offline');
      });

      const { loadMath, whenMathReady, isMathReady } = await freshMathText();

      await expect(loadMath()).rejects.toThrow();
      await expect(whenMathReady()).resolves.toBeUndefined();
      expect(isMathReady()).toBe(false);
    });

  });

});
