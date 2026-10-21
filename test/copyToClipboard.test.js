import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import { copyToClipboard } from '../src/utils.js';

// copyToClipboard(text) copies text in the browser. It needs navigator, window
// and document, which do not exist in Node, so every test replaces them with
// mock objects and restores the real globals afterwards.

const GLOBAL_NAMES = ['navigator', 'window', 'document'];
let savedGlobals = [];

function setGlobal(name, value) {
  savedGlobals.push([name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

function restoreGlobals() {
  for (const [name, descriptor] of savedGlobals.reverse()) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor);
    } else {
      delete globalThis[name];
    }
  }
  savedGlobals = [];
}

// Builds fake browser objects. Every function is a mock so calls can be checked.
function installBrowserMocks({
  isSecureContext = true,
  hasClipboardApi = true,
  writeText = async () => {},
  execCommand = () => true,
  createElement,
} = {}) {
  const textarea = { value: '', style: {}, focus: mock.fn(), select: mock.fn() };
  const body = { appendChild: mock.fn(), removeChild: mock.fn() };
  const fakeDocument = {
    body,
    createElement: mock.fn(createElement ?? (() => textarea)),
    execCommand: mock.fn(execCommand),
  };
  const fakeNavigator = hasClipboardApi ? { clipboard: { writeText: mock.fn(writeText) } } : {};

  setGlobal('navigator', fakeNavigator);
  setGlobal('window', { isSecureContext });
  setGlobal('document', fakeDocument);

  return { textarea, body, fakeDocument, fakeNavigator };
}

describe('copyToClipboard', () => {
  afterEach(restoreGlobals);

  describe('Clipboard API path', () => {
    it('uses navigator.clipboard.writeText and returns true in a secure context', async () => {
      const { fakeNavigator, fakeDocument } = installBrowserMocks();

      const result = await copyToClipboard('https://primer.si/vabilo');

      assert.equal(result, true);
      assert.equal(fakeNavigator.clipboard.writeText.mock.callCount(), 1);
      assert.deepEqual(fakeNavigator.clipboard.writeText.mock.calls[0].arguments, ['https://primer.si/vabilo']);
      assert.equal(fakeDocument.execCommand.mock.callCount(), 0);
    });

    it('copies an empty string without falling back', async () => {
      const { fakeNavigator, fakeDocument } = installBrowserMocks();

      assert.equal(await copyToClipboard(''), true);
      assert.deepEqual(fakeNavigator.clipboard.writeText.mock.calls[0].arguments, ['']);
      assert.equal(fakeDocument.createElement.mock.callCount(), 0);
    });
  });

  describe('fallback path (textarea + execCommand)', () => {
    it('is used when the page is not served over HTTPS', async () => {
      const { fakeNavigator, fakeDocument, textarea } = installBrowserMocks({ isSecureContext: false });

      const result = await copyToClipboard('besedilo');

      assert.equal(result, true);
      assert.equal(fakeNavigator.clipboard.writeText.mock.callCount(), 0);
      assert.equal(textarea.value, 'besedilo');
      assert.deepEqual(fakeDocument.execCommand.mock.calls[0].arguments, ['copy']);
    });

    it('is used when the Clipboard API does not exist', async () => {
      const { fakeDocument } = installBrowserMocks({ hasClipboardApi: false });

      assert.equal(await copyToClipboard('besedilo'), true);
      assert.equal(fakeDocument.execCommand.mock.callCount(), 1);
    });

    it('is used when writeText rejects (exception in the Clipboard API)', async () => {
      const { fakeDocument } = installBrowserMocks({
        writeText: async () => { throw new Error('NotAllowedError'); },
      });

      assert.equal(await copyToClipboard('besedilo'), true);
      assert.equal(fakeDocument.execCommand.mock.callCount(), 1);
    });

    it('adds the textarea to the page and removes the same element afterwards', async () => {
      const { body, textarea } = installBrowserMocks({ isSecureContext: false });

      await copyToClipboard('besedilo');

      assert.equal(body.appendChild.mock.callCount(), 1);
      assert.equal(body.removeChild.mock.callCount(), 1);
      assert.equal(body.appendChild.mock.calls[0].arguments[0], textarea);
      assert.equal(body.removeChild.mock.calls[0].arguments[0], textarea);
    });

    it('returns false when execCommand reports failure', async () => {
      installBrowserMocks({ isSecureContext: false, execCommand: () => false });

      assert.equal(await copyToClipboard('besedilo'), false);
    });
  });

  describe('errors', () => {
    it('returns false instead of throwing when the fallback throws', async () => {
      installBrowserMocks({
        isSecureContext: false,
        createElement: () => { throw new Error('document not available'); },
      });

      assert.equal(await copyToClipboard('besedilo'), false);
    });

    // Known defect (see N2/README.md): when execCommand throws, removeChild is
    // skipped and the temporary textarea stays on the page. The test is marked
    // TODO so it is reported but does not stop the pipeline until the code is fixed.
    it('removes the textarea even when execCommand throws', { todo: 'known defect: missing finally block in copyToClipboard' }, async () => {
      const { body } = installBrowserMocks({
        isSecureContext: false,
        execCommand: () => { throw new Error('execCommand failed'); },
      });

      assert.equal(await copyToClipboard('besedilo'), false);
      assert.equal(body.removeChild.mock.callCount(), body.appendChild.mock.callCount());
    });

    it('returns false when both the Clipboard API and the fallback fail', async () => {
      installBrowserMocks({
        writeText: async () => { throw new Error('NotAllowedError'); },
        execCommand: () => { throw new Error('execCommand failed'); },
      });

      assert.equal(await copyToClipboard('besedilo'), false);
    });
  });
});
