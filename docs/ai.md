# Asking an AI

**Ask AI** (in the toolbar, or under **More**) changes a list from a request such
as “Push everything back a week” or “Add a task for the cake, due Friday”. It is
optional, and nothing is sent anywhere until you send it.

You see the proposed list and exactly which lines change before accepting, and
you can undo it. A proposal's pictures are not loaded until you accept.

Two ways to use it:

- **Your own chat.** Copy the prompt into any AI chat and paste its reply back.
  This needs no key, and the app itself sends nothing.
- **Your own account.** Under **More → AI settings**, connect OpenAI, OpenRouter,
  Anthropic, Google Gemini or a model on your own computer. Set a budget there too: it
  starts at $0, so paid requests are refused until you do.

The whole list goes to whichever model you choose. “What will be sent” shows it.

A key you paste is kept only in memory and is gone when you reload the page.

## For developers

`src/ai-type.js` holds what the model is told and how its answers are checked.
`npm run ai:suite` rewrites `ai-suite.json`, the cases for comparing models with the
kit's `tools/ai-eval.mjs`; that calls real models and is not part of the tests.
