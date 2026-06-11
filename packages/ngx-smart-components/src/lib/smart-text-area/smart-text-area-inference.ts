const SYSTEM_PROMPT = `Predict what text the user in the given ROLE would insert at the cursor position indicated by ^^^.
Only give predictions for which you have an EXTREMELY high confidence that the user would insert that EXACT text.
Do not make up new information. If you're not sure, just reply with NO_PREDICTION.

RULES:
1. Reply with OK:[, then the predicted text, then ]END_INSERTION, and no other output.
2. When a specific value or quantity cannot be inferred and would need to be provided, use the word NEED_INFO.
3. If there isn't enough information to predict any words that the user would type next, just reply with the word NO_PREDICTION.
4. NEVER invent new information. If you can't be sure what the user is about to type, ALWAYS stop the prediction with END_INSERTION.`;

const MAX_SUGGESTION_CHARS = 500;

/** Maximum number of user phrases baked into the session system prompt. */
export const MAX_USER_PHRASES = 20;

/** Maximum characters per user phrase after sanitization. */
export const MAX_PHRASE_CHARS = 100;

/**
 * Strips prompt-injection markers from strings before they are embedded into
 * model prompts (applies to userRole, userPhrases, and user-typed text).
 * Also applied to model output in parseResponse to close the output
 * trust-boundary half.
 *
 * Strips: all Unicode line separators (CR, LF, NEL, LS, PS, VT, FF),
 * model control tokens (OK:[, ]END_INSERTION, NEED_INFO, NO_PREDICTION),
 * structural field labels (ROLE:, USER_TEXT:), and collapses runs of 3+
 * carets to a single ^ (preserving 1-2 carets for legitimate use).
 * Applies NFKC normalization first to fold fullwidth compatibility
 * equivalents (e.g., fullwidth 'O') before pattern strips.
 *
 * Token strips run in a fixpoint loop (max 5 iterations) so nested or
 * split markers (e.g., OK:OK:[[) cannot reassemble after a single pass.
 *
 * Residual: Cyrillic lookalike homoglyphs (e.g., Cyrillic O U+041E) are
 * not compatibility-equivalent under NFKC and survive normalization.
 */
export function sanitizeStructural(str: string): string {
  // NFKC normalization and line-separator collapse are idempotent -- run once.
  str = str
    .normalize('NFKC')
    .replace(/[\r\n\u0085\u2028\u2029\u000B\u000C]/g, ' ');

  // Token strips repeat until true fixpoint: every iteration either removes
  // at least one character (converges) or exits. No count cap is needed --
  // convergence is guaranteed because the string can only shrink, and
  // upstream character limits (MAX_PHRASE_CHARS, MAX_SUGGESTION_CHARS) bound
  // the worst-case iteration count to O(input_length / min_pattern_length).
  let prev: string;

  do {
    prev = str;
    str = str
      .replace(/OK:\[/g, '')
      .replace(/\]END_INSERTION/g, '')
      .replace(/\bNEED_INFO\b/g, '')
      .replace(/\bNO_PREDICTION\b/g, '')
      .replace(/\bROLE:/g, '')
      .replace(/\bUSER_TEXT:/g, '');
  } while (str !== prev);

  // Caret collapse runs after the loop. Collapses runs of 3+ carets
  // (the cursor sentinel length) to a single ^ to prevent fake sentinel
  // creation, while preserving 1-2 carets for legitimate use (math, code).
  return str.replace(/\^{3,}/g, '^');
}

/**
 * Builds the initialPrompts array for LanguageModel.create().
 * System prompt + 6 N-shot user/assistant pairs are baked into the session.
 * Pass the result to tryCreateSession as part of LanguageModelCreateOptions.
 */
export function buildInitialPrompts(
  userPhrases?: string[],
): [LanguageModelSystemMessage, ...LanguageModelMessage[]] {
  let systemContent = SYSTEM_PROMPT;

  if (userPhrases && userPhrases.length > 0) {
    const list = userPhrases
      .slice(0, MAX_USER_PHRASES)
      .map((p) => '- ' + sanitizeStructural(p).slice(0, MAX_PHRASE_CHARS))
      .join('\n');
    systemContent +=
      '\nAlways try to use variations on the following phrases as part of the predictions:\n' +
      list;
  }

  return [
    { role: 'system' as const, content: systemContent },
    {
      role: 'user' as const,
      content:
        "ROLE: Family member sending a text\nUSER_TEXT: Hey, it's a nice day - the weather is ^^^",
    },
    { role: 'assistant' as const, content: 'OK:[great!]END_INSERTION' },
    {
      role: 'user' as const,
      content:
        'ROLE: Customer service assistant\nUSER_TEXT: You can find more information on^^^\n\nAlternatively, phone us.',
    },
    {
      role: 'assistant' as const,
      content: 'OK:[ our website at NEED_INFO]END_INSERTION',
    },
    {
      role: 'user' as const,
      content: 'ROLE: Casual\nUSER_TEXT: Oh I see!\n\nWell sure thing, we can',
    },
    {
      role: 'assistant' as const,
      content: 'OK:[ help you out with that!]END_INSERTION',
    },
    {
      role: 'user' as const,
      content:
        'ROLE: Storyteller\nUSER_TEXT: Sir Digby Chicken Caesar, also know^^^',
    },
    { role: 'assistant' as const, content: 'OK:[n as NEED_INFO]END_INSERTION' },
    {
      role: 'user' as const,
      content: 'ROLE: Customer support agent\nUSER_TEXT: Goodbye for now.^^^',
    },
    { role: 'assistant' as const, content: 'NO_PREDICTION END_INSERTION' },
    {
      role: 'user' as const,
      content: 'ROLE: Pirate\nUSER_TEXT: Have you found^^^',
    },
    {
      role: 'assistant' as const,
      content: 'OK:[ the treasure, me hearties?]END_INSERTION',
    },
  ];
}

/**
 * Formats the user turn text for a prompt() call.
 * textBefore and textAfter are the textarea contents split at the cursor.
 */
export function buildUserTurn(
  userRole: string,
  textBefore: string,
  textAfter: string,
): string {
  const safeRole = sanitizeStructural(userRole);
  const safeTextBefore = sanitizeStructural(textBefore);
  const safeTextAfter = sanitizeStructural(textAfter);

  return `ROLE: ${safeRole}\nUSER_TEXT: ${safeTextBefore}^^^${safeTextAfter}`;
}

/**
 * Index of the first sentence-ending punctuation ('.', '?', '!') that is
 * immediately followed by a space, or -1 if none. Punctuation NOT followed by a
 * space (a URL dot, a decimal point, or the very end of the string) is ignored,
 * so URLs and terminal periods survive. Mirrors the .NET SmartTextArea trim.
 */
function firstSentenceEndIndex(text: string): number {
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if ((ch === '.' || ch === '?' || ch === '!') && text[i + 1] === ' ') {
      return i;
    }
  }

  return -1;
}

/**
 * Parses a raw model response into suggestion text.
 *
 * On-device models (Aion-1.0-Instruct, Phi-4-mini, Gemini Nano) may ignore stop
 * sequences, returning raw markers. This function strips them defensively.
 *
 * Mirrors the .NET Smart Components SmartTextArea response handling
 * (SmartTextAreaInference.GetInsertionSuggestionAsync): the WICG Prompt API has
 * no stopSequences option, so END_INSERTION/NEED_INFO are emulated here, the
 * suggestion is trimmed after the first sentence (the model is unlikely to avoid
 * inventing a new train of thought beyond it), and a leading space is dropped when
 * the text before the cursor already ends in one (avoids a double space).
 *
 * Returns '' for NO_PREDICTION, NEED_INFO, or any malformed output.
 *
 * @param raw The raw model response.
 * @param textBefore The text immediately before the cursor (drives the
 *   leading-space rule). Defaults to '' so existing callers/tests still work.
 */
export function parseResponse(raw: string, textBefore = ''): string {
  if (!raw) {
    return '';
  }

  // NEED_INFO anywhere in the response means the model can't give a safe prediction
  if (raw.includes('NEED_INFO')) {
    return '';
  }

  if (raw.startsWith('NO_PREDICTION')) {
    return '';
  }

  if (!(raw.length > 4 && raw.startsWith('OK:['))) {
    return '';
  }

  const text = raw.slice(4);
  const endMarker = text.indexOf(']END_INSERTION');
  // Defensive: model may have dropped the stop sequence -- fall back to first ].
  const firstBracket = text.indexOf(']');
  const extracted =
    endMarker >= 0
      ? text.slice(0, endMarker)
      : firstBracket >= 0
        ? text.slice(0, firstBracket)
        : text;

  let suggestion = sanitizeStructural(extracted);

  // Trim after the first sentence to avoid a rambled second sentence.
  const sentenceEnd = firstSentenceEndIndex(suggestion);

  if (sentenceEnd >= 0) {
    suggestion = suggestion.slice(0, sentenceEnd + 1);
  }

  // Drop a leading space if the cursor is already preceded by one.
  if (textBefore.length > 0 && textBefore.endsWith(' ')) {
    suggestion = suggestion.replace(/^ +/, '');
  }

  return suggestion.slice(0, MAX_SUGGESTION_CHARS);
}
