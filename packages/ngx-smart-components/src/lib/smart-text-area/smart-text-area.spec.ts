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

async function createComponent(
  userRole = 'Customer service agent',
): Promise<{
  fixture: ComponentFixture<SmartTextArea>;
  component: SmartTextArea;
}> {
  await TestBed.configureTestingModule({
    imports: [SmartTextArea],
  }).compileComponents();

  const fixture = TestBed.createComponent(SmartTextArea);
  fixture.componentRef.setInput('userRole', userRole);
  await fixture.whenStable();

  return { fixture, component: fixture.componentInstance };
}

describe('SmartTextArea', () => {
  let lmMock: ReturnType<typeof makeLanguageModelMock>;

  beforeEach(() => {
    lmMock = makeLanguageModelMock(false);
    (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;
  });

  afterEach(() => {
    // Always restore real timers even if a test failed before calling useRealTimers()
    vi.useRealTimers();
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
    fixture.detectChanges();
    const overlay = fixture.nativeElement.querySelector(
      '.smart-textarea-suggestion-overlay',
    );
    expect(overlay).toBeNull();
  });

  describe('Tab key acceptance', () => {
    it('accepts suggestion on Tab and updates value', async () => {
      const { fixture, component } = await createComponent();
      component.value.set('hello ');
      component.suggestion.set('great!');
      fixture.detectChanges();

      const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);
      await fixture.whenStable();

      expect(component.suggestion()).toBe('');
      expect(component.value()).toBe('hello great!');
    });

    it('does nothing on Tab when no suggestion is active', async () => {
      const { fixture, component } = await createComponent();
      component.value.set('hello');
      fixture.detectChanges();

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
      component.suggestion.set('great!');
      fixture.detectChanges();

      const event = new KeyboardEvent('keydown', { key: 'x', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);
      await fixture.whenStable();

      expect(component.suggestion()).toBe('');
    });

    it('value is unchanged after dismissal', async () => {
      const { fixture, component } = await createComponent();
      component.value.set('hello');
      component.suggestion.set('great!');
      fixture.detectChanges();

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
      component.suggestion.set('great!');
      fixture.detectChanges();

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

      // Set value and wait for afterRenderEffect write phase to update textarea.value
      component.value.set('test');
      fixture.detectChanges();
      await fixture.whenStable();
      // rAF wait ensures afterRenderEffect has written displayValue() to textarea
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      textarea.focus();
      textarea.setSelectionRange(4, 4); // cursor at end-of-line -- end-of-line guard passes

      // Only fake setTimeout; leaving rAF real keeps fixture.whenStable() functional
      vi.useFakeTimers({ toFake: ['setTimeout'] });

      const event = new KeyboardEvent('keyup', { key: 'a', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);

      // At 349ms: debounce has NOT fired -- AI create not called yet
      await vi.advanceTimersByTimeAsync(349);
      expect(lmMock.create).not.toHaveBeenCalled();

      // At 350ms: debounce fires, requestSuggestion runs, AI session created
      await vi.advanceTimersByTimeAsync(1);
      expect(lmMock.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('end-of-line guard', () => {
    it('AI is not called when cursor is mid-line after debounce fires', async () => {
      // Make AI available so the guard (not availability) is what blocks the call
      lmMock = makeLanguageModelMock(true);
      (globalThis as Record<string, unknown>)['LanguageModel'] = lmMock;

      const { fixture, component } = await createComponent();

      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement;

      component.value.set('hello world');
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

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

  describe('model binding via value signal', () => {
    it('value signal updates when set externally', async () => {
      const { component } = await createComponent();
      component.value.set('typed text');
      expect(component.value()).toBe('typed text');
    });

    it('displayValue includes suggestion in inline mode', async () => {
      const { component } = await createComponent();
      component.useOverlay.set(false);
      component.value.set('hello ');
      component.suggestion.set('world');
      expect(component.displayValue()).toBe('hello world');
    });

    it('displayValue excludes suggestion in overlay mode', async () => {
      const { component } = await createComponent();
      component.useOverlay.set(true);
      component.value.set('hello ');
      component.suggestion.set('world');
      expect(component.displayValue()).toBe('hello ');
    });
  });
});
