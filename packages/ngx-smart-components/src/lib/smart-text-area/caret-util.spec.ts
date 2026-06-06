import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { insertTextAtCaretPosition } from './caret-util';

describe('insertTextAtCaretPosition', () => {
  let textarea: HTMLTextAreaElement;

  beforeEach(() => {
    textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.value = 'hello';
    textarea.setSelectionRange(5, 5);
    textarea.focus();
  });

  afterEach(() => {
    document.body.removeChild(textarea);
    vi.restoreAllMocks();
  });

  it('calls execCommand with insertText when it succeeds', () => {
    const execCommandSpy = vi
      .spyOn(document, 'execCommand')
      .mockReturnValue(true);

    insertTextAtCaretPosition(textarea, ' world');

    expect(execCommandSpy).toHaveBeenCalledWith('insertText', false, ' world');
  });

  it('falls back to setRangeText when execCommand returns false', () => {
    vi.spyOn(document, 'execCommand').mockReturnValue(false);
    const setRangeTextSpy = vi.spyOn(textarea, 'setRangeText');

    insertTextAtCaretPosition(textarea, ' world');

    expect(setRangeTextSpy).toHaveBeenCalledWith(' world', 5, 5, 'end');
  });

  it('setRangeText fallback updates textarea value', () => {
    vi.spyOn(document, 'execCommand').mockReturnValue(false);

    insertTextAtCaretPosition(textarea, ' world');

    expect(textarea.value).toBe('hello world');
  });

  it('setRangeText fallback positions cursor after inserted text', () => {
    vi.spyOn(document, 'execCommand').mockReturnValue(false);

    insertTextAtCaretPosition(textarea, ' world');

    // 'hello world'.length = 11
    expect(textarea.selectionStart).toBe(11);
    expect(textarea.selectionEnd).toBe(11);
  });
});
