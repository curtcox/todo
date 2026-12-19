import {
  FEEDBACK_ANALYZE_PROMPT_VERSION,
  FEEDBACK_OPTIMIZE_PROMPT_VERSION,
  prepareFeedbackAnalysis,
  parseFeedbackAnalysis,
  prepareFeedbackOptimization,
  parseFeedbackOptimization,
  applyFeedbackOptimization,
} from '../feedback/ai-handoff.js';
import { object } from './data.js';

export {
  FEEDBACK_ANALYZE_PROMPT_VERSION,
  FEEDBACK_OPTIMIZE_PROMPT_VERSION,
  prepareFeedbackAnalysis,
  parseFeedbackAnalysis,
  prepareFeedbackOptimization,
  parseFeedbackOptimization,
  applyFeedbackOptimization,
};

/**
 * Opt-in AI assistant for bug reports and feature requests.
 * Respects Fragment Kit AI boundaries: explicit consent, cost reservation,
 * bounded text-only output, paste handoff, and explicit user apply.
 */
export function createFeedbackAssistant({ ai, config, type } = {}) {
  if (!ai) return null;
  let generation = 0, activeController = null, pendingSession = null;

  function cancel() {
    generation++;
    pendingSession = null;
    activeController?.abort(new DOMException('Cancelled.', 'AbortError'));
    activeController = null;
  }

  async function prepareAnalysis(report) {
    const session = await prepareFeedbackAnalysis({ report, config, type });
    pendingSession = { id: ++generation, session };
    return session;
  }

  function reviewAnalysis(session, replyText) {
    object(session, 'analysis session');
    if (pendingSession && pendingSession.session.inputHash !== session.inputHash) {
      throw new Error('This AI session was superseded or cancelled. Prepare the prompt again.');
    }
    return parseFeedbackAnalysis(replyText);
  }

  async function analyze({ report, model, maxTokens = 1024, confirmedCost, signal, onText } = {}) {
    const session = await prepareAnalysis(report);
    const current = generation;
    const controller = new AbortController();
    activeController = controller;
    const combined = AbortSignal.any([controller.signal, ...(signal ? [signal] : [])]);
    try {
      const result = await ai.generate({
        model, messages: session.messages, maxTokens, confirmedCost, signal: combined, onText,
      });
      if (current !== generation) throw new DOMException('Cancelled.', 'AbortError');
      const analysis = parseFeedbackAnalysis(result.json ?? result.text);
      return Object.freeze({ ...analysis, session, usage: result.usage, cost: result.cost, model: result.model });
    } finally {
      if (activeController === controller) activeController = null;
    }
  }

  async function prepareOptimization(report, answers = []) {
    const session = await prepareFeedbackOptimization({ report, answers, config, type });
    pendingSession = { id: ++generation, session };
    return session;
  }

  function reviewOptimization(session, replyText) {
    object(session, 'optimization session');
    if (pendingSession && pendingSession.session.inputHash !== session.inputHash) {
      throw new Error('This AI session was superseded or cancelled. Prepare the prompt again.');
    }
    const proposal = parseFeedbackOptimization(replyText, session.snapshot);
    const preview = applyFeedbackOptimization(session.snapshot, proposal);
    return Object.freeze({ proposal, preview: preview.report, stats: preview.stats, session });
  }

  async function optimize({ report, answers = [], model, maxTokens = 2048, confirmedCost, signal, onText } = {}) {
    const session = await prepareOptimization(report, answers);
    const current = generation;
    const controller = new AbortController();
    activeController = controller;
    const combined = AbortSignal.any([controller.signal, ...(signal ? [signal] : [])]);
    try {
      const result = await ai.generate({
        model, messages: session.messages, maxTokens, confirmedCost, signal: combined, onText,
      });
      if (current !== generation) throw new DOMException('Cancelled.', 'AbortError');
      const proposal = parseFeedbackOptimization(result.json ?? result.text, session.snapshot);
      const preview = applyFeedbackOptimization(session.snapshot, proposal);
      return Object.freeze({ proposal, preview: preview.report, stats: preview.stats, session, usage: result.usage, cost: result.cost, model: result.model });
    } finally {
      if (activeController === controller) activeController = null;
    }
  }

  return Object.freeze({
    mode: 'live',
    ai,
    prepareAnalysis,
    reviewAnalysis,
    analyze,
    prepareOptimization,
    reviewOptimization,
    optimize,
    applyOptimization: applyFeedbackOptimization,
    cancel,
  });
}
