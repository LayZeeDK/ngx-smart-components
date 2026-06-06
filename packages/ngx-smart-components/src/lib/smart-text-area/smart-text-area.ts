import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { tryCreateSession } from '../browser-ai/availability';
import {
  buildInitialPrompts,
  buildUserTurn,
  parseResponse,
} from './smart-text-area-inference';
import {
  getCaretOffsetFromOffsetParent,
  insertTextAtCaretPosition,
  scrollTextAreaDownToCaretIfNeeded,
} from './caret-util';

// Cast to a shape that accepts LanguageModelCreateOptions so that
// initialPrompts (not on LanguageModelCreateCoreOptions) is accepted.
// File-scope placement allows the private class field to be typed without
// a local type alias inside the method body.
type LMApi = {
  availability(options?: LanguageModelCreateOptions): Promise<string>;
  create(options?: LanguageModelCreateOptions): Promise<LanguageModel>;
};

/**
 * An AI-powered textarea that suggests text completions using the browser's
 * on-device LanguageModel (WICG Prompt API). Integrates with Angular Signal
 * Forms via FormValueControl<string>.
 *
 * Supports inline ghost-text on pointer devices and an overlay suggestion
 * on touch/coarse-pointer devices. Degrades gracefully when the AI model
 * is unavailable.
 */
@Component({
  selector: 'smart-text-area',
  imports: [],
  template: `
    <textarea #textarea aria-autocomplete="inline"></textarea>
    @if (suggestion() && useOverlay()) {
      <div
        class="smart-textarea-suggestion-overlay"
        aria-hidden="true"
        [style.top.px]="overlayTop()"
        [style.left.px]="overlayLeft()"
        (mousedown)="acceptSuggestion($event)"
        (touchend)="acceptSuggestion($event)"
      >{{ suggestion() }}</div>
    }
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }

    textarea {
      width: 100%;
      box-sizing: border-box;
    }

    .smart-textarea-suggestion-overlay {
      position: absolute;
      pointer-events: auto;
      cursor: pointer;
      opacity: 0.6;
      white-space: pre;
    }
  `,
  host: {
    '(keydown)': 'onKeyDown($event)',
    '(keyup)': 'handleKeyUp($event)',
    '(input)': 'onInput($event)',
    '[attr.data-ai-available]': 'aiAvailable()',
  },
  encapsulation: ViewEncapsulation.Emulated,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SmartTextArea implements FormValueControl<string> {
  /** The user's role used to prime the AI for context-appropriate completions. */
  readonly userRole = input.required<string>();

  /** Optional stock phrases the AI should prefer when generating suggestions. */
  readonly userPhrases = input<string[]>();

  /** Form model value -- the raw user-typed text, excluding any suggestion ghost text. */
  readonly value = model<string>('');

  readonly suggestion = signal<string>('');
  readonly overlayTop = signal<number>(0);
  readonly overlayLeft = signal<number>(0);
  readonly aiAvailable = signal<boolean>(false);

  /** True when the device has a coarse pointer (touch). Set at component init. */
  readonly useOverlay = signal<boolean>(matchMedia('(pointer: coarse)').matches);

  /**
   * In inline mode: value + suggestion drives the textarea so ghost text is
   * visible in the DOM. In overlay mode: textarea shows only the user text;
   * the overlay div shows the suggestion separately.
   */
  readonly displayValue = computed(() =>
    this.useOverlay() ? this.value() : this.value() + this.suggestion(),
  );

  readonly textAreaRef =
    viewChild.required<ElementRef<HTMLTextAreaElement>>('textarea');

  // LanguageModel is a browser-native WICG Prompt API global (on-device, no egress).
  // Captured once at construction -- the API registers synchronously at page-load
  // (like navigator.geolocation). A page script able to replace this global already
  // has full DOM access, so treating the browser global as trusted is the correct
  // threat-model boundary. tryCreateSession returns null for undefined, so the
  // component degrades gracefully when the API is absent.
  private readonly lmApi: LMApi | undefined =
    (globalThis as Record<string, unknown>)['LanguageModel'] as LMApi | undefined;

  private session: LanguageModel | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingAbortController: AbortController | null = null;
  private destroyed = false;

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Invalidate session when userPhrases content changes so initialPrompts are rebaked.
    // JSON serialization guards against new-reference-equal arrays (e.g., a parent
    // that passes [userPhrases]="['phrase']" in a template expression creates a new
    // array reference on every CD cycle; comparing serialized content prevents thrash).
    let lastPhraseKey: string | null = null;
    effect(() => {
      const phraseKey = JSON.stringify(this.userPhrases() ?? null);

      if (phraseKey === lastPhraseKey) {
        return; // content unchanged -- skip teardown
      }
      lastPhraseKey = phraseKey;

      if (this.session === null) {
        return; // no session to tear down yet
      }

      this.pendingAbortController?.abort();
      this.pendingAbortController = null;
      this.session.destroy();
      this.session = null;
      this.aiAvailable.set(false);
    });

    afterRenderEffect({
      earlyRead: () => {
        if (!this.suggestion()) {
          return null;
        }

        return getCaretOffsetFromOffsetParent(
          this.textAreaRef().nativeElement,
        );
      },
      write: (caretPosSignal) => {
        const caretPos = caretPosSignal();

        if (caretPos) {
          this.overlayTop.set(caretPos.top);
          this.overlayLeft.set(caretPos.left);
        }

        const textarea = this.textAreaRef().nativeElement;

        // Set textarea value here instead of via [value] binding to avoid
        // Angular's CD re-asserting the DOM value and fighting user keystrokes.
        textarea.value = this.displayValue();

        if (this.suggestion() && !this.useOverlay()) {
          textarea.setSelectionRange(
            this.value().length,
            this.displayValue().length,
          );
        }
      },
    });

    destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.pendingAbortController?.abort();

      if (this.debounceTimer !== null) {
        clearTimeout(this.debounceTimer);
      }

      this.session?.destroy();
    });
  }

  onInput(event: Event): void {
    const textarea = event.target as HTMLTextAreaElement;
    this.value.set(textarea.value);
    // Clear stale ghost text -- non-keyboard inputs (speech-to-text, autofill)
    // bypass onKeyDown so suggestion would otherwise persist as displayValue.
    this.suggestion.set('');
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      if (this.suggestion()) {
        this.acceptSuggestion(event);
      }

      return;
    }

    if (['Alt', 'Control', 'Shift', 'Meta'].includes(event.key)) {
      return;
    }

    if (this.suggestion() && this.suggestion().startsWith(event.key)) {
      // Advance suggestion -- insert the typed char and remove it from ghost text
      event.preventDefault();
      this.pendingAbortController?.abort();
      this.pendingAbortController = null;
      this.value.set(this.value() + event.key);
      this.suggestion.set(this.suggestion().slice(event.key.length));

      const textarea = this.textAreaRef().nativeElement;
      scrollTextAreaDownToCaretIfNeeded(textarea);
    } else if (this.suggestion()) {
      this.dismissSuggestion();
    }
  }

  handleKeyUp(event: KeyboardEvent): void {
    if (['Alt', 'Control', 'Shift', 'Meta'].includes(event.key)) {
      return;
    }

    if (this.suggestion()) {
      return;
    }

    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => this.requestSuggestion(), 350);
  }

  acceptSuggestion(event: Event): void {
    const currentSuggestion = this.suggestion();

    if (!currentSuggestion) {
      return;
    }

    event.preventDefault();
    this.pendingAbortController?.abort();
    this.pendingAbortController = null;

    const textarea = this.textAreaRef().nativeElement;

    if (this.useOverlay()) {
      // Overlay mode: suggestion is not yet in the textarea -- insert via execCommand
      // to preserve undo history. The fired 'input' event updates value() and clears
      // suggestion(). The idempotent calls below cover the setRangeText fallback path
      // (which does not fire 'input').
      insertTextAtCaretPosition(textarea, currentSuggestion);
      this.value.set(textarea.value);
      this.suggestion.set('');
      return;
    }

    // Inline mode: suggestion is already in textarea.value as a programmatic write-phase
    // assignment. Signal mutation commits it. Undo history does not include the ghost text
    // because the write phase used textarea.value = displayValue() (not execCommand).
    this.value.set(this.value() + currentSuggestion);
    this.suggestion.set('');

    const endPos = this.value().length;
    textarea.setSelectionRange(endPos, endPos);
    scrollTextAreaDownToCaretIfNeeded(textarea);
  }

  private dismissSuggestion(): void {
    this.pendingAbortController?.abort();
    this.pendingAbortController = null;

    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    this.suggestion.set('');
  }

  private async requestSuggestion(): Promise<void> {
    this.debounceTimer = null;
    const textarea = this.textAreaRef().nativeElement;

    if (document.activeElement !== textarea) {
      return;
    }

    const { selectionStart, selectionEnd, value } = textarea;
    const isAtEndOfLine =
      selectionStart === selectionEnd &&
      (selectionStart === value.length || value[selectionStart] === '\n');

    if (!isAtEndOfLine) {
      return;
    }

    // Hoisted outside try/catch so finally can compare identity regardless of
    // which code path threw. Undefined until the prompt path assigns it.
    let controller: AbortController | undefined;

    try {
      // Session creation is inside try so any throw surfaces to the catch below.
      if (this.session === null) {
        const phrasesAtCallTime = JSON.stringify(this.userPhrases() ?? null);
        const initialPrompts = buildInitialPrompts(this.userPhrases());
        this.session = await tryCreateSession(this.lmApi, {
          initialPrompts,
        });

        // Liveness check after async gap: component may have been destroyed
        // while tryCreateSession was awaiting. Destroy the freshly created session
        // to prevent a resource leak -- onDestroy ran while session was null.
        if (this.destroyed) {
          this.session?.destroy();
          this.session = null;
          return;
        }

        // Stale-phrases check: userPhrases effect may have fired while awaiting
        // (effect returned early because session was null during creation). The
        // created session holds stale initialPrompts -- destroy it and schedule
        // an immediate retry so the fresh phrases are used without waiting for
        // the next user keystroke.
        if (JSON.stringify(this.userPhrases() ?? null) !== phrasesAtCallTime) {
          this.session?.destroy();
          this.session = null;

          if (document.activeElement === textarea) {
            this.debounceTimer = setTimeout(() => this.requestSuggestion(), 0);
          }

          return;
        }

        this.aiAvailable.set(this.session !== null);
      }

      if (!this.session) {
        return;
      }

      this.pendingAbortController?.abort();
      // Assign to the hoisted local so the finally identity check works even when
      // a concurrent requestSuggestion overwrites pendingAbortController.
      controller = new AbortController();
      this.pendingAbortController = controller;

      const textBefore = value.substring(0, selectionStart);
      const textAfter = value.substring(selectionStart);
      const userTurn = buildUserTurn(this.userRole(), textBefore, textAfter);
      const valueAtCallTime = this.value();

      const raw = await this.session.prompt(userTurn, {
        signal: controller.signal,
      });

      // Gate on liveness AND stale-value guard after prompt await.
      if (!this.destroyed && this.value() === valueAtCallTime) {
        const parsed = parseResponse(raw);

        if (parsed) {
          this.suggestion.set(parsed);
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }

      // Any non-abort failure (creation or prompt) marks AI as unavailable.
      this.aiAvailable.set(false);
    } finally {
      // Only null the field if this invocation still owns it; a concurrent
      // requestSuggestion may have already replaced it with a newer controller.
      if (this.pendingAbortController === controller) {
        this.pendingAbortController = null;
      }
    }
  }
}
