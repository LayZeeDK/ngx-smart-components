import { describe, expect, it } from 'vitest';
import {
  buildInitialPrompts,
  buildUserTurn,
  parseResponse,
} from './smart-text-area-inference';

describe('buildInitialPrompts', () => {
  it('returns array with system message at index 0', () => {
    const prompts = buildInitialPrompts();
    expect(prompts[0].role).toBe('system');
  });

  it('returns 13 entries: 1 system + 12 user/assistant pairs', () => {
    const prompts = buildInitialPrompts();
    expect(prompts).toHaveLength(13);
  });

  it('includes user phrase in system prompt when provided', () => {
    const prompts = buildInitialPrompts(['Thank you for contacting us']);
    const systemContent = prompts[0].content as string;
    expect(systemContent).toContain('Thank you for contacting us');
  });

  it('includes all user phrases in system prompt', () => {
    const phrases = ['Phrase one', 'Phrase two'];
    const prompts = buildInitialPrompts(phrases);
    const systemContent = prompts[0].content as string;
    expect(systemContent).toContain('Phrase one');
    expect(systemContent).toContain('Phrase two');
  });

  it('does not include phrases section when userPhrases is empty', () => {
    const prompts = buildInitialPrompts([]);
    const systemContent = prompts[0].content as string;
    expect(systemContent).not.toContain('variations on the following phrases');
  });
});

describe('buildUserTurn', () => {
  it('formats the user turn with role and cursor marker', () => {
    const turn = buildUserTurn('Customer service agent', 'Hello', ' world');
    expect(turn).toBe(
      'ROLE: Customer service agent\nUSER_TEXT: Hello^^^ world',
    );
  });

  it('places cursor marker between textBefore and textAfter', () => {
    const turn = buildUserTurn('Role', 'before', 'after');
    expect(turn).toContain('before^^^after');
  });
});

describe('parseResponse', () => {
  it('extracts text from OK:[text]END_INSERTION', () => {
    expect(parseResponse('OK:[great!]END_INSERTION')).toBe('great!');
  });

  it('returns empty string for NO_PREDICTION', () => {
    expect(parseResponse('NO_PREDICTION END_INSERTION')).toBe('');
  });

  it('returns empty string when NEED_INFO appears mid-text', () => {
    expect(parseResponse('OK:[website at NEED_INFO]END_INSERTION')).toBe('');
  });

  it('strips trailing ] defensively when stop sequence is absent', () => {
    expect(parseResponse('OK:[great!]')).toBe('great!');
  });

  it('returns empty string for empty input', () => {
    expect(parseResponse('')).toBe('');
  });

  it('returns empty string for malformed input', () => {
    expect(parseResponse('some random output')).toBe('');
  });

  it('handles multi-word suggestions', () => {
    expect(parseResponse('OK:[ help you out with that!]END_INSERTION')).toBe(
      ' help you out with that!',
    );
  });
});
