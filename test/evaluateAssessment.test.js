import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateAssessment } from '../src/utils.js';

// evaluateAssessment(answers, categories, rules) returns
// { score, level, levelName, missing } for one pipeline.
// Expected behaviour: maturity_rules.json uses the "highest_satisfied" strategy,
// i.e. the result is the highest level whose criteria are all met.

// Small questionnaire: two parent questions with sub-questions (5 scoreable items).
const categories = [
  {
    id: 'build',
    items: [
      {
        id: 'build_present',
        type: 'checkbox',
        items: [
          { id: 'build_triggers', type: 'multiselect' },
          { id: 'build_notes', type: 'text' },
        ],
      },
    ],
  },
  {
    id: 'unit_test',
    items: [
      {
        id: 'test_present',
        type: 'checkbox',
        items: [{ id: 'coverage', type: 'numeric' }],
      },
    ],
  },
];

// Rules in the same shape as maturity_rules.json (id + label + criteria).
const level1 = { id: 1, label: 'Nivo 1', criteria: [] };
const level2 = {
  id: 2,
  label: 'Nivo 2',
  criteria: [
    { item_id: 'build_present', value: true },
    { item_id: 'build_triggers', operator: 'includes', value: 'PUSH' },
  ],
  improvement_suggestions: { build_triggers: 'Dodajte samodejni prožilec ob push.' },
};
const level3 = {
  id: 3,
  label: 'Nivo 3',
  criteria: [
    { item_id: 'build_present', value: true },
    { item_id: 'test_present', value: true },
    { item_id: 'coverage', operator: '>=', value: 60 },
  ],
  improvement_suggestions: { coverage: 'Povečajte pokritost kode na vsaj 60 %.' },
};
const rules = [level3, level2, level1];

const allAnswered = {
  build_present: 'DA',
  build_triggers: ['PUSH'],
  build_notes: 'Gradnja z npm run build',
  test_present: 'DA',
  coverage: 75,
};

describe('evaluateAssessment', () => {
  describe('maturity level', () => {
    it('returns level 1 when no higher level is satisfied', () => {
      const result = evaluateAssessment({}, categories, rules);
      assert.equal(result.level, 1);
      assert.equal(result.levelName, 'Nivo 1');
    });

    it('returns the highest level whose criteria are all met', () => {
      const result = evaluateAssessment(allAnswered, categories, rules);
      assert.equal(result.level, 3);
      assert.equal(result.levelName, 'Nivo 3');
    });

    it('returns level 2 when level 3 is missing one criterion', () => {
      const result = evaluateAssessment({ ...allAnswered, coverage: 59 }, categories, rules);
      assert.equal(result.level, 2);
    });

    it('does not depend on the order of the rules', () => {
      const shuffled = [level2, level1, level3];
      assert.equal(evaluateAssessment(allAnswered, categories, shuffled).level, 3);
      assert.equal(evaluateAssessment({}, categories, shuffled).level, 1);
    });

    it('uses "level" and "name" when the rules use those fields instead of "id" and "label"', () => {
      const renamed = [
        { level: 1, name: 'Začetna', criteria: [] },
        { level: 2, name: 'Napredna', criteria: [{ item_id: 'build_present', value: true }] },
      ];
      const result = evaluateAssessment({ build_present: true }, categories, renamed);
      assert.equal(result.level, 2);
      assert.equal(result.levelName, 'Napredna');
    });

    it('falls back to the lowest defined level when no level is satisfied', () => {
      // No level 1 and no level without criteria: the lowest level is the result.
      const withoutLevel1 = [level3, level2];
      const result = evaluateAssessment({}, categories, withoutLevel1);
      assert.equal(result.level, 2);
      assert.equal(result.levelName, 'Nivo 2');
    });

    it('treats a criterion for an unknown question as not met', () => {
      const withUnknown = [level1, { id: 2, label: 'Nivo 2', criteria: [{ item_id: 'no_such_item', value: true }] }];
      assert.equal(evaluateAssessment(allAnswered, categories, withUnknown).level, 1);
    });
  });

  describe('score', () => {
    it('returns 100 when every question is answered', () => {
      assert.equal(evaluateAssessment(allAnswered, categories, rules).score, 100);
    });

    it('returns 0 when nothing is answered', () => {
      assert.equal(evaluateAssessment({}, categories, rules).score, 0);
    });

    it('returns 0 when the questionnaire has no questions', () => {
      assert.equal(evaluateAssessment({ a: 'DA' }, [], rules).score, 0);
    });

    it('rounds the percentage to the nearest whole number (2 of 3 = 67)', () => {
      const three = [{ id: 'c', items: [
        { id: 'a', type: 'checkbox' },
        { id: 'b', type: 'checkbox' },
        { id: 'c', type: 'checkbox' },
      ] }];
      assert.equal(evaluateAssessment({ a: 'DA', b: true }, three, rules).score, 67);
    });

    it('ignores sub-questions when the parent question is not checked', () => {
      const nested = [{ id: 'x', items: [
        { id: 'parent', type: 'checkbox', items: [{ id: 'child', type: 'checkbox' }] },
      ] }];
      // Only the parent counts: 0 of 1 answered.
      assert.equal(evaluateAssessment({ parent: 'NE', child: 'DA' }, nested, rules).score, 0);
    });

    it('counts sub-questions when the parent question is checked', () => {
      const nested = [{ id: 'x', items: [
        { id: 'parent', type: 'checkbox', items: [{ id: 'child', type: 'checkbox' }] },
      ] }];
      assert.equal(evaluateAssessment({ parent: 'DA', child: 'NE' }, nested, rules).score, 50);
    });

    it('does not count text answers that contain only spaces', () => {
      const textOnly = [{ id: 't', items: [{ id: 'note', type: 'text' }] }];
      assert.equal(evaluateAssessment({ note: '   ' }, textOnly, rules).score, 0);
      assert.equal(evaluateAssessment({ note: 'ok' }, textOnly, rules).score, 100);
    });

    it('counts 0 as a valid numeric answer', () => {
      const numericOnly = [{ id: 'n', items: [{ id: 'coverage', type: 'numeric' }] }];
      assert.equal(evaluateAssessment({ coverage: 0 }, numericOnly, rules).score, 100);
      assert.equal(evaluateAssessment({ coverage: 'abc' }, numericOnly, rules).score, 0);
    });

    it('does not count an empty multiselect answer', () => {
      const multi = [{ id: 'm', items: [{ id: 'triggers', type: 'multiselect' }] }];
      assert.equal(evaluateAssessment({ triggers: [] }, multi, rules).score, 0);
    });
  });

  describe('missing conditions', () => {
    it('names the next level and lists its unmet criteria', () => {
      const answers = { build_present: 'DA', build_triggers: ['PUSH'], test_present: 'NE' };
      const { level, missing } = evaluateAssessment(answers, categories, rules);
      assert.equal(level, 2);
      assert.match(missing[0], /Nivo 3/);
      assert.ok(missing.includes('Povečajte pokritost kode na vsaj 60 %.'));
      assert.ok(missing.some(line => line.includes('test_present')));
    });

    it('does not list criteria that are already met', () => {
      const answers = { build_present: 'DA', build_triggers: ['PUSH'], test_present: 'NE' };
      const { missing } = evaluateAssessment(answers, categories, rules);
      assert.equal(missing.some(line => line.includes('build_present')), false);
      // header + test_present + coverage
      assert.equal(missing.length, 3);
    });

    it('uses the improvement suggestion when one is defined for the criterion', () => {
      const { missing } = evaluateAssessment({ build_present: 'DA' }, categories, rules);
      assert.deepEqual(missing.slice(1), ['Dodajte samodejni prožilec ob push.']);
    });

    it('returns only a congratulation message on the highest level', () => {
      const { missing } = evaluateAssessment(allAnswered, categories, rules);
      assert.equal(missing.length, 1);
      assert.match(missing[0], /najvišji stopnji/);
    });

    it('uses the "name" of the next level when it has no "label"', () => {
      const renamed = [
        { level: 1, name: 'Začetna', criteria: [] },
        { level: 2, name: 'Napredna', criteria: [{ item_id: 'build_present', value: true }] },
      ];
      const { missing } = evaluateAssessment({}, categories, renamed);
      assert.match(missing[0], /Napredna/);
    });

    it('returns at most 15 lines', () => {
      const manyCriteria = Array.from({ length: 20 }, (_, i) => ({ item_id: `q${i}`, value: true }));
      const bigRules = [level1, { id: 2, label: 'Nivo 2', criteria: manyCriteria }];
      const { missing } = evaluateAssessment({}, categories, bigRules);
      assert.equal(missing.length, 15);
    });
  });

  describe('legacy rules with minScore (no criteria)', () => {
    const legacyRules = [
      { level: 1, name: 'Začetna', minScore: 0 },
      { level: 2, name: 'Upravljana', minScore: 25 },
      { level: 3, name: 'Definirana', minScore: 50 },
    ];
    const yesNo = [{ id: 'c', title: 'Gradnja', items: [
      { id: 'a', label: 'A', type: 'yes_no_na' },
      { id: 'b', label: 'B', type: 'yes_no_na' },
    ] }];

    it('chooses the highest level whose minScore is reached', () => {
      const result = evaluateAssessment({ a: 'DA', b: 'NE' }, yesNo, legacyRules);
      assert.equal(result.score, 50);
      assert.equal(result.level, 3);
      assert.equal(result.levelName, 'Definirana');
    });

    it('tells how many points are missing for the next level', () => {
      const four = [{ id: 'c', title: 'Gradnja', items: [
        { id: 'a', label: 'A', type: 'yes_no_na' },
        { id: 'b', label: 'B', type: 'yes_no_na' },
        { id: 'c', label: 'C', type: 'yes_no_na' },
        { id: 'd', label: 'D', type: 'yes_no_na' },
      ] }];
      const result = evaluateAssessment({ a: 'DA' }, four, legacyRules);
      assert.equal(result.score, 25);
      assert.equal(result.level, 2);
      assert.match(result.missing[0], /Definirana/);
      assert.match(result.missing[0], /25 točk/);
    });

    it('counts a non-empty text answer and lists unanswered yes/no questions', () => {
      const mixed = [{ id: 'c', title: 'Gradnja', items: [
        { id: 'a', label: 'Avtomatska gradnja', type: 'checkbox' },
        { id: 'note', label: 'Opomba', type: 'text' },
      ] }];
      // A fourth level is added so that 50 % is not the highest level
      // (on the highest level the list is replaced by a congratulation).
      const fourLevels = [...legacyRules, { level: 4, name: 'Kvantitativno upravljana', minScore: 75 }];
      const result = evaluateAssessment({ note: 'npm run build' }, mixed, fourLevels);
      assert.equal(result.score, 50);
      assert.ok(result.missing.includes('Manjka v Gradnja: Avtomatska gradnja'));
    });

    it('does not count questions answered with "NA"', () => {
      const result = evaluateAssessment({ a: 'DA', b: 'NA' }, yesNo, legacyRules);
      assert.equal(result.score, 100);
    });
  });
});
