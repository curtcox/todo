// Generated from app-config.json by scripts/app-config.mjs; edit the JSON.
export const app = {
  "slug": "todo",
  "name": "Todo",
  "storagePrefix": "todo",
  "canonicalOrigin": "https://curtcox.github.io/todo/",
  "recoveryOrigin": "https://curtcox.github.io/todo/",
  "repo": "curtcox/todo",
  "docs": "https://github.com/curtcox/todo#readme",
  "gallery": "gallery.html",
  "hashbinClientId": "app_de9be2c0-4d1e-4eb6-aa7c-5b35a7972c3b",
  "documentType": "todo",
  "ai": {
    "deployments": {
      "https://curtcox.github.io/todo/": {
        "connection": "direct"
      },
      "http://127.0.0.1:4180/": {
        "connection": "direct"
      },
      "http://localhost:4180/": {
        "connection": "direct"
      }
    },
    "routes": [
      "paste",
      "openrouter",
      "openai",
      "anthropic",
      "gemini",
      "local"
    ],
    "budget": {
      "total": 0,
      "day": 0,
      "month": 0
    },
    "models": [
      {
        "ref": "openai:gpt-4.1-mini-2025-04-14",
        "name": "GPT-4.1 mini",
        "capabilities": [
          "generate",
          "decide"
        ],
        "destination": "OpenAI",
        "pinned": true,
        "prices": {
          "input": 0.4,
          "output": 1.6
        }
      }
    ]
  }
};
