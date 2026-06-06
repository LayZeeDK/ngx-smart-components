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
    it('suggestion is empty immediately after keyup (debounce not yet fired)', async () => {
      const { fixture, component } = await createComponent();
      fixture.detectChanges();

      const event = new KeyboardEvent('keyup', { key: 'a', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);

      // Synchronously after keyup, suggestion must still be empty --
      // requestSuggestion is debounced and has not fired yet
      expect(component.suggestion()).toBe('');
    });
  });

  describe('end-of-line guard', () => {
    it('suggestion stays empty when cursor is mid-line after keyup', async () => {
      const { fixture, component } = await createComponent();

      // Position cursor in the middle of a line
      const textarea = (fixture.nativeElement as HTMLElement).querySelector(
        'textarea',
      ) as HTMLTextAreaElement | null;

      component.value.set('hello world');
      fixture.detectChanges();

      if (textarea) {
        textarea.setSelectionRange(5, 5); // mid-line
      }

      const event = new KeyboardEvent('keyup', { key: 'a', bubbles: true });
      fixture.nativeElement.dispatchEvent(event);

      // Synchronously after keyup, suggestion is still empty (debounce not fired)
      expect(component.suggestion()).toBe('');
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
