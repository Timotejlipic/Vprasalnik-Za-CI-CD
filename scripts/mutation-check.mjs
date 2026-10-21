// Mutation check for Naloga 2 (ZK).
// Puts known bugs into a copy of src/utils.js, one at a time, and runs the
// unit tests against each copy. Every bug must make at least one test fail
// ("detected"). The project files themselves are never changed.
//
// Usage: npm run test:mutations
// Output is in Slovene because it is read by the team; code comments stay in English.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testFiles = [
  'test/utils.test.js',
  'test/checkCriterion.test.js',
  'test/evaluateAssessment.test.js',
  'test/copyToClipboard.test.js',
];

// Each bug: the unit it belongs to, a short description and an exact text replacement.
const mutations = [
  {
    unit: 'checkCriterion',
    description: 'operator "=" ne sprejme več odgovora "DA"',
    find: "return ans === true || ans === 'DA';\n    } else if",
    replace: "return ans === true;\n    } else if",
  },
  {
    unit: 'checkCriterion',
    description: 'operator ">=" postane ">" (napaka na meji)',
    find: "if (op === '>=') return numAns >= numVal;",
    replace: "if (op === '>=') return numAns > numVal;",
  },
  {
    unit: 'checkCriterion',
    description: 'manjkajoč številski odgovor se šteje kot 0',
    find: "if (isNaN(numAns) || ans === undefined || ans === null || ans === '') return false;",
    replace: 'if (isNaN(numAns)) return false;',
  },
  {
    unit: 'checkCriterion',
    description: 'pri "includes" se presledki okoli vrednosti ne odstranijo',
    find: "return ans.split(',').map(s => s.trim()).includes(value) || ans === value;",
    replace: "return ans.split(',').includes(value) || ans === value;",
  },
  {
    unit: 'evaluateAssessment',
    description: 'stopnje se preverjajo od najnižje proti najvišji',
    find: 'return bId - aId;',
    replace: 'return aId - bId;',
  },
  {
    unit: 'evaluateAssessment',
    description: 'podvprašanja se štejejo, tudi če nadrejeno vprašanje ni označeno',
    find: 'traverseScore(item.items, isChecked);',
    replace: 'traverseScore(item.items, true);',
  },
  {
    unit: 'evaluateAssessment',
    description: 'odstotek se zaokroži navzdol namesto na najbližje število',
    find: 'const score = Math.min(100, Math.round((filledScore / maxPossible) * 100));',
    replace: 'const score = Math.min(100, Math.floor((filledScore / maxPossible) * 100));',
  },
  {
    unit: 'evaluateAssessment',
    description: 'seznam manjkajočih pogojev vsebuje že izpolnjene pogoje',
    find: 'if (!checkCriterion(answers, crit)) {\n          const itemID',
    replace: 'if (checkCriterion(answers, crit)) {\n          const itemID',
  },
  {
    unit: 'copyToClipboard',
    description: 'Clipboard API se uporabi brez preverjanja HTTPS',
    find: 'if (navigator.clipboard && window.isSecureContext) {',
    replace: 'if (navigator.clipboard) {',
  },
  {
    unit: 'copyToClipboard',
    description: 'ob napaki v rezervni poti vrne true namesto false',
    find: '  } catch {\n    return false;\n  }\n}',
    replace: '  } catch {\n    return true;\n  }\n}',
  },
  {
    unit: 'copyToClipboard',
    description: 'začasni textarea se ne odstrani s strani',
    find: '    document.body.removeChild(ta);\n',
    replace: '',
  },
  {
    unit: 'getSuperCategory',
    description: 'ID razdelka se ne pretvori več v male črke',
    find: "const lowercaseId = (sectionId || '').toLowerCase();",
    replace: "const lowercaseId = (sectionId || '');",
  },
];

// Colours only in a real terminal (not when the output is saved to a file).
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = code => text => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const green = paint('32');
const red = paint('31');
const yellow = paint('33');
const bold = paint('1');
const dim = paint('2');

// Slovene grammar: 1 test, 2 testa, 3-4 testi, 5+ testov.
function failedTestsText(count) {
  const mod100 = count % 100;
  if (mod100 === 1) return `padel je ${count} test`;
  if (mod100 === 2) return `padla sta ${count} testa`;
  if (mod100 === 3 || mod100 === 4) return `padli so ${count} testi`;
  return `padlo je ${count} testov`;
}

function runTests(dir) {
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...testFiles], {
    cwd: dir,
    encoding: 'utf8',
  });
  // Collect failing tests (not suites, not TODO tests) from the TAP output.
  const lines = result.stdout.split('\n');
  const failed = [];
  let total = 0;
  let todo = 0;
  lines.forEach((line, i) => {
    const totalMatch = line.match(/^# tests (\d+)/);
    if (totalMatch) total = Number(totalMatch[1]);
    const todoMatch = line.match(/^# todo (\d+)/);
    if (todoMatch) todo = Number(todoMatch[1]);
    const match = line.match(/^\s*not ok \d+ - (.*)$/);
    if (!match || line.includes('# TODO')) return;
    const block = lines.slice(i + 1, i + 12).join('\n');
    if (block.includes("type: 'suite'")) return;
    failed.push(match[1].trim());
  });
  return { exitCode: result.status, failed, total, todo };
}

function makeWorkCopy(utilsSource) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mutation-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.mkdirSync(path.join(dir, 'test'));
  fs.copyFileSync(path.join(projectRoot, 'package.json'), path.join(dir, 'package.json'));
  fs.writeFileSync(path.join(dir, 'src/utils.js'), utilsSource);
  for (const file of testFiles) {
    fs.copyFileSync(path.join(projectRoot, file), path.join(dir, file));
  }
  return dir;
}

function runOnCopy(utilsSource) {
  const dir = makeWorkCopy(utilsSource);
  try {
    return runTests(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Returns the line number of the change and the first line that differs.
function describeChange(source, find, replace) {
  const offset = source.indexOf(find);
  const findLines = find.split('\n');
  const replaceLines = replace.split('\n');
  let i = 0;
  while (i < findLines.length - 1 && findLines[i] === replaceLines[i]) i++;
  const lineNumber = source.slice(0, offset).split('\n').length + i;
  const before = findLines[i].trim();
  const after = replaceLines[i] === undefined || replaceLines[i].trim() === '' ? '(vrstica izbrisana)' : replaceLines[i].trim();
  return { lineNumber, before, after };
}

const original = fs.readFileSync(path.join(projectRoot, 'src/utils.js'), 'utf8').replace(/\r\n/g, '\n');
const line = '='.repeat(64);

console.log('');
console.log(bold('PREVERJANJE TESTOV Z VNESENIMI NAPAKAMI'));
console.log(line);
console.log('Vsaka napaka se vnese v ZAČASNO kopijo src/utils.js.');
console.log('Datoteke v projektu se ne spremenijo.');
console.log('Napaka je ZAZNANA, če zaradi nje pade vsaj en test.');
console.log('');

// Step 1: the tests must pass on the unchanged code, otherwise the check means nothing.
console.log(bold('1. korak: testi na nespremenjeni kodi'));
const baseline = runOnCopy(original);
if (baseline.exitCode !== 0) {
  console.log(red(`   ✘ Testi padajo že na nespremenjeni kodi (${failedTestsText(baseline.failed.length)}):`));
  baseline.failed.forEach(name => console.log(`     - ${name}`));
  console.log('   Najprej popravi teste ali kodo, nato ponovno poženi preverjanje.');
  process.exit(1);
}
const todoNote = baseline.todo > 0 ? ` (od tega ${baseline.todo} TODO – znana napaka, ne šteje)` : '';
console.log(green(`   ✔ ${baseline.total} testov, noben ne pade${todoNote} – lahko začnemo`));
console.log('');

// Step 2: one bug at a time.
console.log(bold(`2. korak: vnašanje napak (${mutations.length})`));
const summary = [];
mutations.forEach((m, index) => {
  const label = `[${String(index + 1).padStart(2)}/${mutations.length}]`;
  console.log('');
  console.log(`${bold(label)} ${bold(m.unit)}`);
  console.log(`   Napaka:    ${m.description}`);

  if (!original.includes(m.find)) {
    console.log(yellow('   Rezultat:  ⚠ NI VNESENA – besedila za zamenjavo ni več v kodi.'));
    console.log(dim('              Koda se je spremenila; posodobi seznam napak v scripts/mutation-check.mjs.'));
    summary.push({ ...m, status: 'not-applied' });
    return;
  }

  const change = describeChange(original, m.find, m.replace);
  console.log(`   Mesto:     src/utils.js, vrstica ${change.lineNumber}`);
  console.log(`   Prej:      ${dim(change.before)}`);
  console.log(`   Potem:     ${change.after}`);

  const { exitCode, failed } = runOnCopy(original.replace(m.find, m.replace));
  if (exitCode !== 0) {
    console.log(green(`   Rezultat:  ✔ ZAZNANA – ${failedTestsText(failed.length)}, npr.:`));
    failed.slice(0, 3).forEach(name => console.log(`              - ${name}`));
    if (failed.length > 3) console.log(dim(`              ... in še ${failed.length - 3}`));
    summary.push({ ...m, status: 'detected', failed: failed.length });
  } else {
    console.log(red('   Rezultat:  ✘ NI ZAZNANA – noben test ni padel.'));
    console.log(dim('              Test za to obnašanje manjka ali ne preverja dovolj natančno.'));
    summary.push({ ...m, status: 'missed' });
  }
});

// Step 3: summary.
const detected = summary.filter(s => s.status === 'detected').length;
console.log('');
console.log(line);
console.log(bold('POVZETEK'));
summary.forEach((s, index) => {
  const mark = s.status === 'detected' ? green('✔') : s.status === 'missed' ? red('✘') : yellow('⚠');
  console.log(`  ${mark} ${String(index + 1).padStart(2)}. ${s.unit.padEnd(19)} ${s.description}`);
});
console.log('');
console.log(`Zaznanih napak: ${bold(`${detected} od ${mutations.length}`)}`);
if (detected === mutations.length) {
  console.log(green('✔ Testi so ujeli vse vnesene napake.'));
} else {
  if (summary.some(s => s.status === 'missed')) {
    console.log(red('✘ Nekatere napake niso bile zaznane (✘) – dopolni teste za ta obnašanja.'));
  }
  if (summary.some(s => s.status === 'not-applied')) {
    console.log(yellow('⚠ Nekatere napake niso bile vnesene (⚠) – posodobi seznam napak v scripts/mutation-check.mjs.'));
  }
}
console.log('');
process.exit(detected === mutations.length ? 0 : 1);
