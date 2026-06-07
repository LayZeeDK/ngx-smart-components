import { MediaMatcher } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { SmartTextArea } from './smart-text-area';

// TODO: add stale-phrases race test with vi.useFakeTimers() -- see smart-textarea-story-coverage.plan.md deferred item.
// The race condition in requestSuggestion() (lines 378-387) requires controlling timing of async
// session creation relative to a userPhrases change; story play functions cannot reliably do this.

function makeLanguageModelMock(available = false) {
  const mock = {
    availability: vi.fn().mockResolvedValue(available ? 'available' : 'unavailable'),
    create: vi.fn().mockResolvedValue({
      prompt: vi.fn().mockResolvedValue('NO_PREDICTION END_INSERTION'),
      destroy: vi.fn(),
    }),
  };
  return mock;
}

function makeMediaMatcherStub(matches: boolean) {
  return {
    matchMedia: (_q: string) => ({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  };
}

// Tracked so afterEach can await stability before tearing down
let currentFixture: ComponentFixture<SmartTextArea> | null = null;

async function createComponent(
  userRole = 'Customer service agent',
  mediaMatches = false,
): Promise<{
  fixture: ComponentFixture<SmartTextArea>;
  component: SmartTextArea;
}> {
  await TestBed.configureTestingModule({
    imports: [SmartTextArea],
    providers: [
      { provide: MediaMatcher, useValue: makeMediaMatcherStub(mediaMatches) },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(SmartTextArea);
  currentFixture = fixture;
  fixture.componentRef.setInput('userRole', userRole);
  await fixture.whenStable();

  return { fixture, component: fixture.componentInstance };
}

/**
 * Wait for two animation frames so afterRenderEffect write phase completes.
 * A single rAF may not be enough if the write phase is scheduled one frame
 * after the CD run.
 */
async function waitForRenderEffect(): Promise<void> {
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

describe('SmartTextArea', () => {
  let lmMock: ReturnType<typeof makeLanguageModelMock>;

  beforeEach(() => {
    lmMock = makeLanguageModelMock(false);
    (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;
  });

  afterEach(async () => {
    // Restore real timers first so that whenStable() can use rAF
    vi.useRealTimers();

    // Await stability before teardown to prevent pending rAF callbacks from
    // afterRenderEffect firing against a destroyed fixture (cross-test flake)
    if (currentFixture) {
      await currentFixture.whenStable();
      currentFixture = null;
    }

    delete (globalThis as Record<string, unknown>)['LanguageModel'];
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('creates with userRole input', async () => {
    const { component } = await createComponent('Test role');
    expect(component).toBeTruthy();
  });

  it('aiAvailable is false when LanguageModel is unavailable', async () => {
    const { component } = await createComponent();
    expect(component.aiAvailable()).toBe(false);
  });

  it('renders textarea element', async () => {
    const { fixture } = await createComponent();
    const textarea = fixture.nativeElement.querySelector('textarea');
    expect(textarea).not.toBeNull();
  });

  it('does not render overlay when suggestion is empty', async () => {
    const { fixture } = await createComponent();
    await fixture.whenStable();
    const overlay = fixture.nativeElement.querySelector(
      '.smart-textarea-suggestion-overlay',
    );
    expect(overlay).toBeNull();
  });

  it('puts aria-autocomplete="inline" on the inner textarea, not the host', async () => {
    const { fixture } = await createComponent();
    const textarea = (fixture.nativeElement as HTMLElement).querySelector('textarea');
    expect(textarea?.getAttribute('aria-autocomplete')).toBe('inline');
    expect((fixture.nativeElement as HTMLElement).getAttribute('aria-autocomplete')).toBeNull();
  });

  describe('non-keyboard input handling', () => {
    it('clears suggestion when input event fires (speech-to-text / autofill path)', async () => {
      const { fixture, component } = await createComponent();
      // Seed internal suggestion state for the test
      (component as any)._suggestion.set('great!');
      await fixture.whenStable();

      // Simulate speech-to-text or autofill firing an input event directly,
      // bypassing onKeyDown which normally clears the suggestion
      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;
      textarea.value = 'spoken text';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await fixture.whenStable();

      expect(component.suggestion()).toBe('');
      expect(component.value()).toBe('spoken text');
    });
  });

  describe('userPhrases session invalidation', () => {
    it('destroys session and resets aiAvailable when userPhrases changes', async () => {
      const { fixture, component } = await createComponent();

      // Inject a live session to simulate post-init session state
      const mockSession = { destroy: vi.fn(), prompt: vi.fn() };
      (component as any)._session.set(mockSession);
      // aiAvailable is now computed -- it becomes true automatically
      expect(component.aiAvailable()).toBe(true);

      // Change the userPhrases input -- effect should tear down the session
      fixture.componentRef.setInput('userPhrases', ['new phrase']);
      await fixture.whenStable();

      expect(mockSession.destroy).toHaveBeenCalledTimes(1);
      expect(component.aiAvailable()).toBe(false);
    });

    it('does not throw when userPhrases changes before any session is created', async () => {
      const { fixture } = await createComponent();

      // No session has been created yet -- effect guard should prevent teardown
      expect(() => {
        fixture.componentRef.setInput('userPhrases', ['phrase']);
      }).not.toThrow();
    });
  });

  describe('Tab key acceptance', () => {
    it('accepts suggestion on Tab and updates value', async () => {
      const { fixture, component } = await createComponent();
      component.value.set('hello ');
      (component as any)._suggestion.set('great!');
      await fixture.whenStable();

      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);
      await fixture.whenStable();

      expect(component.suggestion()).toBe('');
      expect(component.value()).toBe('hello great!');
    });

    it('does nothing on Tab when no suggestion is active', async () => {
      const { fixture, component } = await createComponent();
      component.value.set('hello');
      await fixture.whenStable();

      const beforeValue = component.value();
      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);
      await fixture.whenStable();

      expect(component.value()).toBe(beforeValue);
    });
  });

  describe('suggestion dismissal', () => {
    it('dismisses suggestion on non-matching non-modifier keydown', async () => {
      const { fixture, component } = await createComponent();
      (component as any)._suggestion.set('great!');
      await fixture.whenStable();

      const event = new KeyboardEvent('keydown', { key: 'x', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);
      await fixture.whenStable();

      expect(component.suggestion()).toBe('');
    });

    it('value is unchanged after dismissal', async () => {
      const { fixture, component } = await createComponent();
      component.value.set('hello');
      (component as any)._suggestion.set('great!');
      await fixture.whenStable();

      const event = new KeyboardEvent('keydown', { key: 'x', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);
      await fixture.whenStable();

      expect(component.value()).toBe('hello');
    });
  });

  describe('suggestion advancement', () => {
    it('advances suggestion when typed key matches first char', async () => {
      const { fixture, component } = await createComponent();
      component.value.set('hello ');
      (component as any)._suggestion.set('great!');
      await fixture.whenStable();

      const event = new KeyboardEvent('keydown', {
        key: 'g',
        bubbles: true,
        cancelable: true,
      });
      fixture.nativeElement.dispatchEvent(event);
      await fixture.whenStable();

      expect(component.value()).toBe('hello g');
      expect(component.suggestion()).toBe('reat!');
    });
  });

  describe('debounce', () => {
    it('AI is not called before 350ms and IS called after', async () => {
      // Make AI available so lmMock.create is the observable for timer firing
      lmMock = makeLanguageModelMock(true);
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      // Set value, render, then wait for afterRenderEffect write phase to set
      // textarea.value = displayValue() before relying on selectionStart checks
      component.value.set('test');
      await fixture.whenStable();
      await waitForRenderEffect();

      // Guard: confirm textarea DOM value reflects signal before proceeding
      expect(textarea.value).toBe('test');

      textarea.focus();
      textarea.setSelectionRange(4, 4); // cursor at end of 'test' -- end-of-line guard passes

      // Only fake setTimeout; leaving rAF real keeps fixture.whenStable() functional
      // (Angular GitHub #55295: faking rAF causes whenStable() to hang in browser mode)
      vi.useFakeTimers({ toFake: ['setTimeout'] });

      const event = new KeyboardEvent('keyup', { key: 'a', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);

      // At 349ms: debounce has NOT fired -- AI create not called yet
      await vi.advanceTimersByTimeAsync(349);
      expect(lmMock.create).not.toHaveBeenCalled();

      // Cross 350ms boundary (351ms total) -- debounce fires, session created
      await vi.advanceTimersByTimeAsync(2);
      expect(lmMock.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('end-of-line guard', () => {
    it('AI is not called when cursor is mid-line after debounce fires', async () => {
      // Make AI available so the guard (not unavailability) blocks the call
      lmMock = makeLanguageModelMock(true);
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('hello world');
      await fixture.whenStable();
      await waitForRenderEffect();

      // Guard: confirm textarea DOM value reflects signal before proceeding
      expect(textarea.value).toBe('hello world');

      textarea.focus();
      textarea.setSelectionRange(5, 5); // mid-line: 'hello|world'

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      const event = new KeyboardEvent('keyup', { key: 'a', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);

      // Advance past 350ms -- debounce fires, requestSuggestion runs,
      // but end-of-line guard (cursor mid-line) returns before AI is called
      await vi.advanceTimersByTimeAsync(500);

      expect(lmMock.create).not.toHaveBeenCalled();
    });
  });

  describe('modifier key handling', () => {
    it('modifier-only keyup does not schedule AI request', async () => {
      lmMock = makeLanguageModelMock(true);
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('test');
      await fixture.whenStable();
      await waitForRenderEffect();

      textarea.focus();
      textarea.setSelectionRange(4, 4);

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      // Dispatch Shift keyup -- a modifier-only event that must not schedule AI
      const event = new KeyboardEvent('keyup', { key: 'Shift', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);

      // Advance well past debounce threshold -- if a timer was scheduled it would fire
      await vi.advanceTimersByTimeAsync(500);

      expect(lmMock.create).not.toHaveBeenCalled();
    });
  });

  describe('session lifecycle', () => {
    it('destroys session created mid-await when component is destroyed before create resolves', async () => {
      lmMock = makeLanguageModelMock(true);

      // Replace create with a deferred promise so we control when it resolves
      let resolveMock!: (session: { destroy: ReturnType<typeof vi.fn>; prompt: ReturnType<typeof vi.fn> }) => void;
      const deferred = new Promise<{ destroy: ReturnType<typeof vi.fn>; prompt: ReturnType<typeof vi.fn> }>(
        (resolve) => {
          resolveMock = resolve;
        },
      );
      lmMock.create.mockReturnValue(deferred);
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('test');
      await fixture.whenStable();
      await waitForRenderEffect();

      expect(textarea.value).toBe('test');
      textarea.focus();
      textarea.setSelectionRange(4, 4);

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      fixture.nativeElement.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'a', bubbles: true }),
      );

      // Advance past debounce -- requestSuggestion starts, create is called, deferred is pending
      await vi.advanceTimersByTimeAsync(351);
      expect(lmMock.create).toHaveBeenCalledTimes(1);

      // Destroy the component while create is still pending (session is null at this point)
      fixture.destroy();
      currentFixture = null; // prevent afterEach double-cleanup

      // Resolve the deferred with a session mock
      const mockSession = { destroy: vi.fn(), prompt: vi.fn() };
      resolveMock(mockSession);

      // Flush microtask chain: deferred -> tryCreateSession -> requestSuggestion continuation
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      // The post-await liveness guard must have called destroy on the newly created session
      expect(mockSession.destroy).toHaveBeenCalledTimes(1);
    });

    it('destroys stale session when userPhrases changes while tryCreateSession is awaiting', async () => {
      lmMock = makeLanguageModelMock(true);

      let resolveMock!: (session: { destroy: ReturnType<typeof vi.fn>; prompt: ReturnType<typeof vi.fn> }) => void;
      const deferred = new Promise<{ destroy: ReturnType<typeof vi.fn>; prompt: ReturnType<typeof vi.fn> }>(
        (resolve) => {
          resolveMock = resolve;
        },
      );
      lmMock.create.mockReturnValue(deferred);
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('test');
      await fixture.whenStable();
      await waitForRenderEffect();

      textarea.focus();
      textarea.setSelectionRange(4, 4);

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      fixture.nativeElement.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'a', bubbles: true }),
      );

      // Advance past debounce -- requestSuggestion starts, create is called, deferred is pending
      await vi.advanceTimersByTimeAsync(351);
      expect(lmMock.create).toHaveBeenCalledTimes(1);

      // Change userPhrases while create is still pending.
      // setInput is synchronous for signal inputs -- userPhrases() returns the new value
      // immediately. The effect fires but returns early (session is still null during creation).
      fixture.componentRef.setInput('userPhrases', ['new phrase']);

      // Resolve the deferred -- session was built with stale initialPrompts
      const mockSession = { destroy: vi.fn(), prompt: vi.fn() };
      resolveMock(mockSession);

      // Flush microtask chain so the stale-phrases guard runs
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      // The stale-phrases guard must have destroyed the stale session
      expect(mockSession.destroy).toHaveBeenCalledTimes(1);

      // The guard schedules an immediate retry (setTimeout 0, still a fake timer)
      // when the textarea has focus -- advance 1ms to fire it
      await vi.advanceTimersByTimeAsync(1);
      expect(lmMock.create).toHaveBeenCalledTimes(2);
    });

    it('sets aiAvailable to false when session creation throws a non-abort error', async () => {
      lmMock = makeLanguageModelMock(true);
      // Override create to reject -- factory default resolves, rejection path needs explicit override
      lmMock.create.mockRejectedValue(new Error('Model error'));
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('test');
      await fixture.whenStable();
      await waitForRenderEffect();

      expect(textarea.value).toBe('test');
      textarea.focus();
      textarea.setSelectionRange(4, 4);

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      fixture.nativeElement.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'a', bubbles: true }),
      );

      // Advance past debounce -- requestSuggestion fires, create rejects, catch clears session
      await vi.advanceTimersByTimeAsync(351);
      // Flush rejection microtask
      await Promise.resolve();
      await Promise.resolve();

      expect(component.aiAvailable()).toBe(false);
    });
  });

  describe('model binding via value signal', () => {
    it('value signal updates when set externally', async () => {
      const { component } = await createComponent();
      component.value.set('typed text');
      expect(component.value()).toBe('typed text');
    });

    it('displayValue includes suggestion in inline mode', async () => {
      // Use (component as any)._suggestion to seed internal state for pure computed test
      const { component } = await createComponent('Customer service agent', false);
      component.value.set('hello ');
      (component as any)._suggestion.set('world');
      expect(component.displayValue()).toBe('hello world');
    });

    it('displayValue excludes suggestion in overlay mode', async () => {
      // Use (component as any)._suggestion to seed internal state for pure computed test;
      // overlay mode is controlled via the MediaMatcher stub (mediaMatches: true)
      const { component } = await createComponent('Customer service agent', true);
      component.value.set('hello ');
      (component as any)._suggestion.set('world');
      expect(component.displayValue()).toBe('hello ');
    });
  });

  describe('overlay mode acceptance', () => {
    it('inserts suggestion and clears it on overlay mousedown', async () => {
      const { fixture, component } = await createComponent('Customer service agent', true);

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('hello ');
      await fixture.whenStable();
      await waitForRenderEffect();

      textarea.focus();
      textarea.setSelectionRange(6, 6);

      (component as any)._suggestion.set('world');
      await fixture.whenStable();
      await waitForRenderEffect();

      const overlay = (fixture.nativeElement as HTMLElement).querySelector(
        '.smart-textarea-suggestion-overlay',
      ) as HTMLElement;
      expect(overlay).not.toBeNull();

      overlay.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await fixture.whenStable();

      expect(component.value()).toBe('hello world');
      expect(component.suggestion()).toBe('');
    });
  });

  describe('requestSuggestion guards', () => {
    it('does not create session when textarea loses focus before debounce fires', async () => {
      lmMock = makeLanguageModelMock(true);
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('test');
      await fixture.whenStable();
      await waitForRenderEffect();

      // Per advisor Critical: focus first so blur() actually moves activeElement.
      textarea.focus();
      textarea.setSelectionRange(4, 4);

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      fixture.nativeElement.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'a', bubbles: true }),
      );

      textarea.blur();

      await vi.advanceTimersByTimeAsync(351);
      await Promise.resolve();
      await Promise.resolve();

      expect(lmMock.create).not.toHaveBeenCalled();
    });

    it('discards suggestion when value changes while prompt is pending', async () => {
      lmMock = makeLanguageModelMock(true);
      let resolvePrompt!: (value: string) => void;
      lmMock.create.mockResolvedValue({
        prompt: vi.fn().mockReturnValue(
          new Promise<string>((r) => {
            resolvePrompt = r;
          }),
        ),
        destroy: vi.fn(),
      });
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('initial ');
      await fixture.whenStable();
      await waitForRenderEffect();

      textarea.focus();
      textarea.setSelectionRange(8, 8);

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      fixture.nativeElement.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'a', bubbles: true }),
      );

      // Advance debounce; flush microtasks for availability() + create() async steps.
      await vi.advanceTimersByTimeAsync(351);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      // Guard: confirm create was called so the stale-value scenario is real (not vacuous).
      expect(lmMock.create).toHaveBeenCalled();

      // Mutate value while prompt is pending (sync signal write, no timer needed).
      component.value.set('changed value');

      // Resolve prompt -- stale-value guard should discard the suggestion.
      resolvePrompt('OK:[suggestion]END_INSERTION');
      await Promise.resolve();
      await Promise.resolve();

      expect(component.suggestion()).toBe('');
    });

    it('destroys session and resets aiAvailable when prompt rejects', async () => {
      lmMock = makeLanguageModelMock(true);
      const destroyMock = vi.fn();
      lmMock.create.mockResolvedValue({
        prompt: vi.fn().mockRejectedValue(new Error('Prompt failure')),
        destroy: destroyMock,
      });
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('test');
      await fixture.whenStable();
      await waitForRenderEffect();

      textarea.focus();
      textarea.setSelectionRange(4, 4);

      vi.useFakeTimers({ toFake: ['setTimeout'] });

      fixture.nativeElement.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'a', bubbles: true }),
      );

      // Flush through session creation and prompt rejection.
      await vi.advanceTimersByTimeAsync(351);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(destroyMock).toHaveBeenCalledTimes(1);
      expect(component.aiAvailable()).toBe(false);
    });
  });
});
