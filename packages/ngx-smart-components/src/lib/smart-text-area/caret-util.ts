/**
 * Mirror-div approach for pixel-accurate caret position measurement.
 * Returns top/left/height relative to the textarea's offset parent.
 */
export function getCaretOffsetFromOffsetParent(elem: HTMLTextAreaElement): {
  top: number;
  left: number;
  height: number;
} {
  const computed = window.getComputedStyle(elem);

  const mirror = document.createElement('div');

  Object.assign(mirror.style, {
    position: 'absolute',
    visibility: 'hidden',
    top: '-9999px',
    left: '-9999px',
    overflowX: 'hidden',
    overflowY: 'auto',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    width: `${elem.clientWidth}px`,
    font: computed.font,
    letterSpacing: computed.letterSpacing,
    lineHeight: computed.lineHeight,
    paddingTop: computed.paddingTop,
    paddingRight: computed.paddingRight,
    paddingBottom: computed.paddingBottom,
    paddingLeft: computed.paddingLeft,
  });

  mirror.textContent = elem.value.substring(0, elem.selectionStart ?? 0);

  const marker = document.createElement('span');
  marker.textContent = '​'; // zero-width space as caret position marker
  mirror.appendChild(marker);

  document.body.appendChild(mirror);

  try {
    const lineHeight =
      parseFloat(computed.lineHeight) || parseFloat(computed.fontSize);

    return {
      top:
        marker.offsetTop +
        parseFloat(computed.borderTopWidth) +
        elem.offsetTop -
        elem.scrollTop,
      left:
        marker.offsetLeft +
        parseFloat(computed.borderLeftWidth) +
        elem.offsetLeft -
        elem.scrollLeft,
      height: lineHeight,
    };
  } finally {
    document.body.removeChild(mirror);
  }
}

/**
 * Scrolls the textarea down so the caret remains visible after text insertion.
 * Only scrolls down -- that is the only scenario after suggestion acceptance.
 */
export function scrollTextAreaDownToCaretIfNeeded(
  textArea: HTMLTextAreaElement,
): void {
  const computed = window.getComputedStyle(textArea);
  const lineHeight =
    parseFloat(computed.lineHeight) || parseFloat(computed.fontSize);
  const caretOffset = getCaretOffsetFromOffsetParent(textArea);

  // caretOffset.top is relative to the offset parent, convert back to content-relative
  const caretContentTop =
    caretOffset.top -
    parseFloat(computed.borderTopWidth) -
    textArea.offsetTop +
    textArea.scrollTop;

  if (
    caretContentTop >
    textArea.clientHeight + textArea.scrollTop - lineHeight
  ) {
    textArea.scrollTop =
      caretContentTop - textArea.clientHeight + lineHeight;
  }
}

/**
 * Inserts text at the current caret position in a textarea.
 *
 * Prefers execCommand('insertText') to preserve the undo stack.
 * Falls back to setRangeText when execCommand returns false (e.g., in
 * programmatic or off-screen contexts). The fallback forfeits undo history.
 *
 * **Security note:** The inserted text is written as plain text into a
 * `<textarea>`, which is safe against XSS in that context. However,
 * callers that subsequently use `textarea.value` in an `innerHTML`
 * assignment, `document.write`, or a server-side template MUST
 * HTML-escape the value before doing so. This function does not sanitize
 * for HTML contexts.
 */
export function insertTextAtCaretPosition(
  textArea: HTMLTextAreaElement,
  text: string,
): void {
  if (document.execCommand('insertText', false, text)) {
    return;
  }

  // Fallback: does not preserve undo history
  const { selectionStart, selectionEnd } = textArea;
  textArea.setRangeText(text, selectionStart, selectionEnd, 'end');
}
