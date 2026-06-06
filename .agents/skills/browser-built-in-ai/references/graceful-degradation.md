# Graceful Degradation Pattern

Use this pattern for AI features that enhance the application but are not
required. When a Built-in AI API is unavailable, hide or disable the feature.
Do NOT fall back to WebLLM -- it has a different API surface and is not a
drop-in replacement.

## Generic helper

Works with any Built-in AI API global (Summarizer, Writer, Rewriter,
Translator, LanguageDetector, LanguageModel). Pass the global object itself
-- `typeof` naturally handles feature detection when the global is undefined.

**Contract:** returns `null` for all non-`"available"` states; never triggers a download.
Use inside feature components that consume an AI API.

```javascript
async function tryCreateSession(api, options = {}) {
  if (typeof api === 'undefined') {
    return null;
  }

  const availability = await api.availability(options);

  // 'downloadable'/'downloading' would trigger a multi-hour model download as a
  // side effect. Call create() only when the model is already available.
  if (availability !== 'available') {
    return null;
  }

  return api.create(options);
}
```

## Bootstrap provisioning

**Contract:** passes `"downloadable"` through to trigger a model download.
Use only from provisioning contexts (setup scripts, a dedicated download UI) -- never from feature components.

Use `create()` with a `monitor` callback only in a dedicated bootstrap context
(setup script, app init, or a "Download AI model" button) -- not inside
components that use the AI feature. Calling `create()` when availability is
`"downloadable"` triggers a model download that may take minutes to hours.

```javascript
async function downloadAndCreate(api, options = {}, onProgress) {
  if (typeof api === 'undefined') {
    return null;
  }

  const availability = await api.availability(options);

  if (availability === 'unavailable') {
    return null; // device cannot support this API
  }

  return api.create({
    ...options,
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => {
        onProgress?.(Math.round(e.loaded * 100));
      });
    },
  });
}
```

Only call this from user-activation contexts (click, keypress) when
availability is `"downloadable"`. Once the download completes, the model
is cached and `tryCreateSession` will return `"available"` on subsequent calls.

## Per-API usage

```javascript
// Summarizer
const summarizer = await tryCreateSession(Summarizer, {
  type: 'key-points',
  format: 'markdown',
  length: 'short',
});
if (summarizer) {
  const summary = await summarizer.summarize(text);
  summarizer.destroy();
} else {
  // Hide summarization UI
}

// Writer
const writer = await tryCreateSession(Writer, { tone: 'formal' });
if (writer) {
  const draft = await writer.write(prompt);
  writer.destroy();
} else {
  // Hide AI writing assistance
}

// Translator
const translator = await tryCreateSession(Translator, {
  sourceLanguage: 'en',
  targetLanguage: 'fr',
});
if (translator) {
  const translated = await translator.translate(text);
  translator.destroy();
} else {
  // Hide translation feature
}

// LanguageModel (general-purpose)
const session = await tryCreateSession(LanguageModel, {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
});
if (session) {
  const result = await session.prompt('Analyze this text...');
  session.destroy();
} else {
  // Hide AI analysis feature
}
```

## Bootstrap and shared model

Per the WICG Built-in AI specification, Summarizer, Writer, Rewriter,
Translator, and LanguageDetector share the same underlying on-device model as
LanguageModel. When `LanguageModel` reports `"available"`, the shared model is
already downloaded and all other APIs backed by the same model should also be
immediately available without a separate download step.

If your project's bootstrap or CI warm-up script checks only
`LanguageModel.availability()`, verify empirically that the other APIs you use
(e.g. `Summarizer.availability()`) also return `"available"` on a machine where
`LanguageModel` is `"available"`. If they do not, add per-API availability
checks to your bootstrap script for each additional API.

## Key behaviors

- Returns `null` on unsupported browsers (global undefined)
- Returns `null` when the model is unavailable on the device
- Triggers model download if availability is `"downloadable"` (requires user activation)
- Shows download progress via the monitor callback
- The returned instance is ready to use with API-specific methods
- Always `destroy()` instances when done to free resources
