import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkCriterion } from '../src/utils.js';

// checkCriterion(answers, criterion) decides whether one rule criterion is met
// by the given answers. Expected behaviour is taken from the operator
// descriptions in maturity_rules.json ("rule_operators").

describe('checkCriterion', () => {
  describe('operator "=" with value true', () => {
    it('returns true when the answer is true', () => {
      assert.equal(checkCriterion({ a: true }, { item_id: 'a', operator: '=', value: true }), true);
    });

    it('returns true when the answer is "DA"', () => {
      assert.equal(checkCriterion({ a: 'DA' }, { item_id: 'a', operator: '=', value: true }), true);
    });

    it('returns false when the answer is "NE"', () => {
      assert.equal(checkCriterion({ a: 'NE' }, { item_id: 'a', operator: '=', value: true }), false);
    });

    it('returns false when the question is unanswered', () => {
      assert.equal(checkCriterion({}, { item_id: 'a', operator: '=', value: true }), false);
    });

    it('treats a missing operator as "="', () => {
      assert.equal(checkCriterion({ a: 'DA' }, { item_id: 'a', value: true }), true);
      assert.equal(checkCriterion({ a: 'NE' }, { item_id: 'a', value: true }), false);
    });
  });

  describe('operator "=" with value false', () => {
    it('returns true when the answer is false or "NE"', () => {
      assert.equal(checkCriterion({ a: false }, { item_id: 'a', value: false }), true);
      assert.equal(checkCriterion({ a: 'NE' }, { item_id: 'a', value: false }), true);
    });

    it('returns true when the question is unanswered (undefined, null or empty string)', () => {
      assert.equal(checkCriterion({}, { item_id: 'a', value: false }), true);
      assert.equal(checkCriterion({ a: null }, { item_id: 'a', value: false }), true);
      assert.equal(checkCriterion({ a: '' }, { item_id: 'a', value: false }), true);
    });

    it('returns false when the answer is true or "DA"', () => {
      assert.equal(checkCriterion({ a: true }, { item_id: 'a', value: false }), false);
      assert.equal(checkCriterion({ a: 'DA' }, { item_id: 'a', value: false }), false);
    });
  });

  describe('operator "=" with other values', () => {
    it('returns true when the answer is strictly equal to the value', () => {
      assert.equal(checkCriterion({ a: 'GitHub' }, { item_id: 'a', value: 'GitHub' }), true);
    });

    it('returns false when only the type differs ("5" vs 5)', () => {
      assert.equal(checkCriterion({ a: '5' }, { item_id: 'a', value: 5 }), false);
    });
  });

  describe('operator "includes"', () => {
    it('returns true when the multiselect array contains the value', () => {
      assert.equal(checkCriterion({ t: ['PUSH', 'PULLRQ'] }, { item_id: 't', operator: 'includes', value: 'PULLRQ' }), true);
    });

    it('returns false when the multiselect array does not contain the value', () => {
      assert.equal(checkCriterion({ t: ['PUSH'] }, { item_id: 't', operator: 'includes', value: 'PULLRQ' }), false);
    });

    it('returns false for an empty multiselect array', () => {
      assert.equal(checkCriterion({ t: [] }, { item_id: 't', operator: 'includes', value: 'PUSH' }), false);
    });

    it('accepts a comma separated string and ignores spaces around values', () => {
      assert.equal(checkCriterion({ t: 'PUSH, PULLRQ' }, { item_id: 't', operator: 'includes', value: 'PULLRQ' }), true);
    });

    it('does not match a part of a value inside a comma separated string', () => {
      assert.equal(checkCriterion({ t: 'PUSH_TAG, MANUAL' }, { item_id: 't', operator: 'includes', value: 'PUSH' }), false);
    });

    it('returns false when the answer is missing or not a list/string', () => {
      assert.equal(checkCriterion({}, { item_id: 't', operator: 'includes', value: 'PUSH' }), false);
      assert.equal(checkCriterion({ t: 42 }, { item_id: 't', operator: 'includes', value: 'PUSH' }), false);
    });
  });

  describe('numeric operators', () => {
    it('">=" returns true on the boundary and above, false below', () => {
      const crit = { item_id: 'cov', operator: '>=', value: 60 };
      assert.equal(checkCriterion({ cov: 60 }, crit), true);
      assert.equal(checkCriterion({ cov: 61 }, crit), true);
      assert.equal(checkCriterion({ cov: 59 }, crit), false);
    });

    it('">" returns false on the boundary', () => {
      const crit = { item_id: 'cov', operator: '>', value: 60 };
      assert.equal(checkCriterion({ cov: 60 }, crit), false);
      assert.equal(checkCriterion({ cov: 60.5 }, crit), true);
    });

    it('"<=" returns true on the boundary and below, false above', () => {
      const crit = { item_id: 'min', operator: '<=', value: 10 };
      assert.equal(checkCriterion({ min: 10 }, crit), true);
      assert.equal(checkCriterion({ min: 9 }, crit), true);
      assert.equal(checkCriterion({ min: 11 }, crit), false);
    });

    it('"<" returns false on the boundary', () => {
      const crit = { item_id: 'min', operator: '<', value: 10 };
      assert.equal(checkCriterion({ min: 10 }, crit), false);
      assert.equal(checkCriterion({ min: 9 }, crit), true);
    });

    it('converts numeric strings to numbers', () => {
      assert.equal(checkCriterion({ cov: '80' }, { item_id: 'cov', operator: '>=', value: 60 }), true);
      assert.equal(checkCriterion({ cov: '80' }, { item_id: 'cov', operator: '>=', value: '60' }), true);
    });

    it('returns false when the answer is missing, even if 0 would satisfy the rule', () => {
      const crit = { item_id: 'min', operator: '<', value: 10 };
      assert.equal(checkCriterion({}, crit), false);
      assert.equal(checkCriterion({ min: null }, crit), false);
      assert.equal(checkCriterion({ min: '' }, crit), false);
    });

    it('returns false when the answer is not a number', () => {
      assert.equal(checkCriterion({ cov: 'veliko' }, { item_id: 'cov', operator: '>=', value: 60 }), false);
    });
  });

  describe('invalid criteria', () => {
    it('returns false for an unknown operator', () => {
      assert.equal(checkCriterion({ a: 5 }, { item_id: 'a', operator: '!=', value: 3 }), false);
    });

    it('returns false when the criterion points to a question that has no answer', () => {
      assert.equal(checkCriterion({ a: 'DA' }, { item_id: 'does_not_exist', value: true }), false);
    });
  });
});
