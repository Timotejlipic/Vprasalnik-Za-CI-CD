import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getSuperCategory } from '../src/utils.js';

// getSuperCategory(sectionId) maps a questionnaire section ID to a group
// shown on the dashboard. Keywords are searched in English and Slovene,
// regardless of letter case.

describe('getSuperCategory', () => {
  describe('known keywords', () => {
    it('returns "Gradnja (Build)" when the ID contains "build"', () => {
      assert.equal(getSuperCategory('my_build_pipeline'), 'Gradnja (Build)');
    });

    it('returns "Gradnja (Build)" when the ID contains "gradnja"', () => {
      assert.equal(getSuperCategory('gradnja_cevovoda'), 'Gradnja (Build)');
    });

    it('returns "Testiranje (Test)" when the ID contains "test"', () => {
      assert.equal(getSuperCategory('unit_tests'), 'Testiranje (Test)');
    });

    it('returns "Namestitev (Deploy)" when the ID contains "deploy"', () => {
      assert.equal(getSuperCategory('production_deploy'), 'Namestitev (Deploy)');
    });

    it('returns "Namestitev (Deploy)" when the ID contains "namestitev"', () => {
      assert.equal(getSuperCategory('namestitev_aplikacije'), 'Namestitev (Deploy)');
    });
  });

  describe('letter case', () => {
    it('ignores letter case in the section ID', () => {
      assert.equal(getSuperCategory('BUILD'), 'Gradnja (Build)');
      assert.equal(getSuperCategory('Unit_Test'), 'Testiranje (Test)');
      assert.equal(getSuperCategory('Deploy_Prod'), 'Namestitev (Deploy)');
    });
  });

  describe('unknown or missing IDs', () => {
    it('returns "Ostalo" when no keyword is found', () => {
      assert.equal(getSuperCategory('monitoring'), 'Ostalo');
    });

    it('returns "Ostalo" for an empty, null or undefined ID', () => {
      assert.equal(getSuperCategory(''), 'Ostalo');
      assert.equal(getSuperCategory(null), 'Ostalo');
      assert.equal(getSuperCategory(undefined), 'Ostalo');
    });
  });
});
