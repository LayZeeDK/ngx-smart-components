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
  untracked,
  viewChild,
} from '@angular/core';
import { MediaMatcher } from '@angular/cdk/layout';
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
      >
        {{ suggestion() }}
      </div>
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

  private readonly _suggestion = signal<string>('');
  readonly suggestion = this._suggestion.asReadonly();

  private readonly _overlayTop = signal<number>(0);
  readonly overlayTop = this._overlayTop.asReadonly();

  private readonly _overlayLeft = signal<number>(0);
  readonly overlayLeft = this._overlayLeft.asReadonly();

  // Active LanguageModel session. Derived signals read this reactively.
  private readonly _session = signal<LanguageModel | null>(null);
  readonly aiAvailable = computed(() => this._session() !== null);

  private readonly _useOverlay = signal<boolean>(false);
  /** True when the device has a coarse pointer (touch). Initialized and kept reactive in constructor. */
  readonly useOverlay = this._useOverlay.asReadonly();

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

  // Memoized serialization of userPhrases for value-equality change detection.
  // computed() caches the string result and only notifies dependents when the
  // JSON content changes -- reference-equal arrays with identical content do
  // not trigger teardown.
  private readonly _phraseKey = computed(() =>
    JSON.stringify(this.userPhrases() ?? null),
  );

  // LanguageModel is a browser-native WICG Prompt API global (on-device, no egress).
  // Captured once at construction -- the API registers synchronously at page-load
  // (like navigator.geolocation). A page script able to replace this global already
  // has full DOM access, so treating the browser global as trusted is the correct
  // threat-model boundary. tryCreateSession returns null for undefined, so the
  // component degrades gracefully when the API is absent.
  private readonly lmApi: LMApi | undefined = (
    globalThis as Record<string, unknown>
  )['LanguageModel'] as LMApi | undefined;

  private readonly mediaMatcher = inject(MediaMatcher);
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingAbortController: AbortController | null = null;
  private destroyed = false;

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Initialize useOverlay reactively via MediaMatcher (CDK -- SSR-safe, DI-overridable).
    // A change listener keeps the signal current when the user switches input devices
    // or when pointer type changes (e.g., tablet with external keyboard attached).
    const mql = this.mediaMatcher.matchMedia('(pointer: coarse)');
    this._useOverlay.set(mql.matches);
    const pointerHandler = (e: MediaQueryListEvent) =>
      this._useOverlay.set(e.matches);
    mql.addEventListener('change', pointerHandler);

    // Invalidate session when userPhrases content changes so initialPrompts are rebaked.
    // _phraseKey is read tracked (the trigger); _session is read via untracked() to avoid
    // subscribing as a reactive dependency. Without untracked, setting _session to a new
    // session would re-run this effect and immediately destroy the session just created.
    effect(() => {
      const _ = this._phraseKey(); // tracked -- triggers on phrase content change

      const currentSession = untracked(() => this._session());

      if (currentSession === null) {
        return; // no session to tear down yet
      }

      this.pendingAbortController?.abort();
      this.pendingAbortController = null;
      currentSession.destroy();
      this._session.set(null);
    });

    afterRenderEffect({
      earlyRead: () => {
        if (!this.suggestion()) {
          return null;
        }

        return getCaretOffsetFromOffsetParent(this.textAreaRef().nativeElement);
      },
      write: (caretPosSignal) => {
        const caretPos = caretPosSignal();

        if (caretPos) {
          this._overlayTop.set(caretPos.top);
          this._overlayLeft.set(caretPos.left);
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
      mql.removeEventListener('change', pointerHandler);
      this.destroyed = true;
      this.pendingAbortController?.abort();

      if (this.debounceTimer !== null) {
        clearTimeout(this.debounceTimer);
      }

      this._session()?.destroy();
    });
  }

  onInput(event: Event): void {
    const textarea = event.target as HTMLTextAreaElement;
    this.value.set(textarea.value);
    // Clear stale ghost text -- non-keyboard inputs (speech-to-text, autofill)
    // bypass onKeyDown so suggestion would otherwise persist as displayValue.
    this._suggestion.set('');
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
      this._suggestion.set(this.suggestion().slice(event.key.length));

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
      this._suggestion.set('');
      return;
    }

    // Inline mode: suggestion is already in textarea.value as a programmatic write-phase
    // assignment. Signal mutation commits it. Undo history does not include the ghost text
    // because the write phase used textarea.value = displayValue() (not execCommand).
    this.value.set(this.value() + currentSuggestion);
    this._suggestion.set('');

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

    this._suggestion.set('');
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
      if (this._session() === null) {
        // Capture the call-time phrase key before the async gap -- _phraseKey()
        // returns the current computed value which may change while awaiting.
        const phrasesAtCallTime = JSON.stringify(this.userPhrases() ?? null);
        const initialPrompts = buildInitialPrompts(this.userPhrases());
        this._session.set(
          await tryCreateSession(this.lmApi, {
            initialPrompts,
            expectedOutputs: [{ type: 'text', languages: ['en'] }],
            // Deterministic decoding for autocomplete, matching .NET Smart
            // Components SmartTextArea (Temperature=0). The WICG Prompt API only
            // exposes temperature + topK (no topP / penalties) and requires both
            // to be set together; temperature 0 + topK 1 is greedy. A near-zero
            // temperature also suppresses the chat-reply tendency of the
            // instruct-tuned on-device model. (Qwen3-class models caution that
            // greedy decoding can repeat on long generations; the single-sentence
            // trim in parseResponse bounds the output, so it is safe here.)
            temperature: 0,
            topK: 1,
          }),
        );

        // Liveness check after async gap: component may have been destroyed
        // while tryCreateSession was awaiting. Destroy the freshly created session
        // to prevent a resource leak -- onDestroy ran while session was null.
        if (this.destroyed) {
          this._session()?.destroy();
          this._session.set(null);
          return;
        }

        // Stale-phrases check: userPhrases effect may have fired while awaiting
        // (effect returned early because session was null during creation). The
        // created session holds stale initialPrompts -- destroy it and schedule
        // an immediate retry so the fresh phrases are used without waiting for
        // the next user keystroke.
        if (JSON.stringify(this.userPhrases() ?? null) !== phrasesAtCallTime) {
          this._session()?.destroy();
          this._session.set(null);

          if (document.activeElement === textarea) {
            this.debounceTimer = setTimeout(() => this.requestSuggestion(), 0);
          }

          return;
        }
      }

      const session = this._session();

      if (!session) {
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

      const raw = await session.prompt(userTurn, {
        signal: controller.signal,
      });

      // Gate on liveness AND stale-value guard after prompt await.
      if (!this.destroyed && this.value() === valueAtCallTime) {
        const parsed = parseResponse(raw, textBefore);

        if (parsed) {
          this._suggestion.set(parsed);
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }

      // Any non-abort failure (creation or prompt) -- abort any in-flight request,
      // then clear the session so the next keystroke can attempt recovery.
      this.pendingAbortController?.abort();
      this.pendingAbortController = null;
      this._session()?.destroy();
      this._session.set(null);
    } finally {
      // Only null the field if this invocation still owns it; a concurrent
      // requestSuggestion may have already replaced it with a newer controller.
      if (this.pendingAbortController === controller) {
        this.pendingAbortController = null;
      }
    }
  }
}
