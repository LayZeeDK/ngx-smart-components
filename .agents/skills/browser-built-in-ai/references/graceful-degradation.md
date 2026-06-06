# Graceful Degradation Pattern

Use this pattern for AI features that enhance the application but are not
required. When a Built-in AI API is unavailable, hide or disable the feature.
Do NOT fall back to WebLLM -- it has a different API surface and is not a
drop-in replacement.

## Availability guard

The same four steps work for every Built-in AI API global: `LanguageModel`,
`Summarizer`, `Writer`, `Rewriter`, `Translator`, `LanguageDetector`,
`Proofreader`. Substitute the global name.

**Contract:** returns `null` for all non-`"available"` states; never triggers a download.
Use this pattern inside feature components that consume an AI API.

```javascript
// LanguageModel example -- substitute any Built-in AI global.

if (typeof LanguageModel === 'undefined') {
  return null; // Not supported in this browser -- hide the feature
}

const availability = await LanguageModel.availability(options);

// 'downloadable'/'downloading' would trigger a multi-hour model download as a
// side effect. Call create() only when the model is already available.
if (availability !== 'available') {
  return null; // Model not ready -- hide the feature
}

const session = await LanguageModel.create(options);
```

To trigger and monitor a model download (setup scripts, a "Download AI model"
button), see `## Bootstrap provisioning` below -- do not add `monitor` here.

## Bootstrap provisioning

**Contract:** passes `"downloadable"` through to trigger a model download.
Use only from provisioning contexts (setup scripts, a dedicated download UI) -- never from feature components.

Use `create()` with a `monitor` callback only in a dedicated bootstrap context
(setup script, app init, or a "Download AI model" button) -- not inside
components that use the AI feature. Calling `create()` when availability is
`"downloadable"` triggers a model download that may take minutes to hours.

```javascript
async function downloadLanguageModel(options = {}, onProgress) {
  if (typeof LanguageModel === 'undefined') {
    return null;
  }

  const availability = await LanguageModel.availability(options);

  if (availability === 'unavailable') {
    return null; // device cannot support this API
  }

  return LanguageModel.create({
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
is cached and subsequent `LanguageModel.availability()` calls return
`"available"`. Apply the same pattern for `Summarizer`, `Writer`, etc.

## Per-API usage

```javascript
// Summarizer
if (typeof Summarizer === 'undefined') {
  // Hide summarization UI
} else {
  const availability = await Summarizer.availability({ type: 'key-points', format: 'markdown', length: 'short' });
  if (availability === 'available') {
    const summarizer = await Summarizer.create({ type: 'key-points', format: 'markdown', length: 'short' });
    const summary = await summarizer.summarize(text);
    summarizer.destroy();
  } else {
    // Hide summarization UI
  }
}

// Writer
if (typeof Writer === 'undefined') {
  // Hide AI writing assistance
} else {
  const availability = await Writer.availability({ tone: 'formal' });
  if (availability === 'available') {
    const writer = await Writer.create({ tone: 'formal' });
    const draft = await writer.write(prompt);
    writer.destroy();
  } else {
    // Hide AI writing assistance
  }
}

// Rewriter
if (typeof Rewriter === 'undefined') {
  // Hide AI rewriting assistance
} else {
  const availability = await Rewriter.availability({ tone: 'more-formal', length: 'shorter' });
  if (availability === 'available') {
    const rewriter = await Rewriter.create({ tone: 'more-formal', length: 'shorter' });
    const result = await rewriter.rewrite(originalText, { context: 'email to client' });
    rewriter.destroy();
  } else {
    // Hide AI rewriting assistance
  }
}

// Translator
if (typeof Translator === 'undefined') {
  // Hide translation feature
} else {
  const availability = await Translator.availability({ sourceLanguage: 'en', targetLanguage: 'fr' });
  if (availability === 'available') {
    const translator = await Translator.create({ sourceLanguage: 'en', targetLanguage: 'fr' });
    const translated = await translator.translate(text);
    translator.destroy();
  } else {
    // Hide translation feature
  }
}

// LanguageDetector
if (typeof LanguageDetector === 'undefined') {
  // Hide language detection
} else {
  const availability = await LanguageDetector.availability();
  if (availability === 'available') {
    const languageDetector = await LanguageDetector.create();
    const results = await languageDetector.detect(text);
    const topLanguage = results[0]?.detectedLanguage;
    languageDetector.destroy();
  } else {
    // Hide language detection
  }
}

// LanguageModel (general-purpose)
if (typeof LanguageModel === 'undefined') {
  // Hide AI analysis feature
} else {
  const availability = await LanguageModel.availability({
    expectedInputs: [{ type: 'text', languages: ['en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
  });
  if (availability === 'available') {
    const session = await LanguageModel.create({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    const result = await session.prompt('Analyze this text...');
    session.destroy();
  } else {
    // Hide AI analysis feature
  }
}

// Proofreader (Chrome OT 141-145 only -- verify trial is still active before shipping)
if (typeof Proofreader === 'undefined') {
  // Hide proofreading feature
} else {
  const availability = await Proofreader.availability();
  if (availability === 'available') {
    const proofreader = await Proofreader.create();
    const corrections = await proofreader.proofread(text);
    proofreader.destroy();
  } else {
    // Hide proofreading feature
  }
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
