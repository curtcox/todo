import { createDialog, element, download } from '../ui/dialog.js';
import { createDocuments } from '../core/envelope.js';
import { isCID } from '../core/cid.js';
import {
  getRuntimeContext,
  onRuntimeChange,
  ensureRuntimeCollector,
  registerCollector,
  registerFeedbackPanel,
  unregisterFeedbackPanel,
} from '../core/runtime-context.js';
import { REPORT_LIMITS, redactSensitive, normalizeReport, serializeReport, reportSizeBreakdown } from './schema.js';
import { collectEnvironment, collectAsyncEnvironment, processScreenshotBlob, captureDisplayScreenshot, captureAppScreenshot } from './collector.js';
import { createPasteFeedbackAssistant } from './ai-handoff.js';
import { openScreenshotAnnotator } from './annotate.js';
import {
  report256tUrl, reportViewerUrl, reportFileName, buildReportZip, githubIssueUrl, mailtoUrl,
  quoteSubethaReport, sendSubethaReport, shareReport, copyReportJson, copyReportMarkdown,
  copyReportRich, openGitHubGist, submitReportWebhook,
} from './export.js';
import { describeError } from './on-error.js';
import { createQrSequencePlayer } from './qr-player.js';
import { createReportViewer } from './viewer.js';

const formatBytes = size => size < 1024 ? `${size} B` : size < 1024 * 1024 ? `${(size / 1024).toFixed(1)} KiB` : `${(size / 1024 / 1024).toFixed(1)} MiB`;

/**
 * Standard Feedback / Bug Report & Feature Request panel for any Fragment Kit app.
 * Collects version info, environment, console/error/network logs, screenshots (with
 * built-in blackout/blur/highlight annotation), optional document snapshot, user notes,
 * and AI assistance (auto-wired to live createAi() when present, or zero-network
 * copy-prompt / paste-JSON handoff otherwise). Exports identical CID-verified bundles
 * to 256t/HashBin, copy/paste (Markdown, rich HTML, JSON), visible QR code sequences,
 * unpacked ZIP archive, local JSON file, GitHub Issues & Gist, Web Share, mailto:,
 * optional Subetha notifications, and optional HTTPS intake webhooks.
 */
export function createFeedbackPanel({
  config = null,
  type = null,
  urlState = null,
  store = null,
  collector = null,
  getSnapshot = null,
  getDocumentCid = null,
  captureScreenshot = null,
  getExtra = null,
  appVersion = null,
  kitVersion = null,
  offlineStatus = null,
  assistant = undefined,
  services = null,
  subethaTopic = null,
  supportEmail = null,
  webhookUrl = null,
  webhookHeaders = null,
  shell = null,
  container = null,
  onOpenDocument = null,
  scanner = null,
  autoOpenReport = true,
  isDefault = false,
  fetchSource = (...args) => globalThis.fetch(...args),
  document: doc = globalThis.document,
  window: win = globalThis.window,
  navigator: nav = globalThis.navigator,
} = {}) {
  const ctx = () => getRuntimeContext(doc);
  const getConfig = () => config ?? ctx().config ?? {};
  const getType = () => type ?? ctx().type ?? null;
  const contentBase = () => getConfig().hashbin?.contentBase;
  const getUrlState = () => urlState ?? ctx().urlState ?? ctx().hashbinPanel?.urlState ?? null;
  const getStore = () => store ?? ctx().store ?? ctx().hashbinPanel?.store ?? null;
  const getSnapshotFn = () => getSnapshot ?? ctx().hashbinPanel?.getSnapshot ?? null;
  const getOpenDocumentFn = () => onOpenDocument ?? (ctx().hashbinPanel?.onLoad ? (d => ctx().hashbinPanel.onLoad(d, null)) : null);
  const getServices = () => services ?? ctx().services ?? null;
  const getCollector = () => {
    if (collector) return collector;
    return ctx().collector ?? ensureRuntimeCollector(doc, getConfig());
  };
  const getOfflineStatus = () => {
    if (typeof offlineStatus === 'function') return offlineStatus();
    if (typeof offlineStatus === 'boolean') return offlineStatus;
    return ctx().offlineReady;
  };
  const getSubethaTopic = () => subethaTopic ?? getConfig()?.feedback?.subethaTopic ?? 'feedback';
  const getSupportEmail = () => supportEmail ?? getConfig()?.feedback?.supportEmail ?? '';
  const getWebhookUrl = () => webhookUrl ?? getConfig()?.feedback?.webhookUrl ?? '';
  const getWebhookHeaders = () => webhookHeaders ?? getConfig()?.feedback?.webhookHeaders ?? {};

  if (collector) registerCollector(collector, doc);
  else ensureRuntimeCollector(doc, getConfig());

  let pasteAssistant = null;
  let customAssistant = assistant === false ? false : (assistant ?? null);
  function getAssistant() {
    if (customAssistant === false) return null;
    if (customAssistant) return customAssistant;
    if (ctx().aiAssistant) return ctx().aiAssistant;
    pasteAssistant ??= createPasteFeedbackAssistant({ config: getConfig(), type: getType() });
    return pasteAssistant;
  }

  const host = container ?? shell?.drawer?.body ?? doc?.body;
  const button = element('button', 'Report bug / Feature', { type: 'button', id: 'feedback-open' }, doc);
  host?.append(button);

  const viewer = createReportViewer({
    config: getConfig(),
    type: getType(),
    store: getStore(),
    scanner,
    getSnapshot: getSnapshotFn(),
    onOpenDocument: getOpenDocumentFn(),
    resolveContext: () => ({
      config: getConfig(),
      type: getType(),
      store: getStore(),
      getSnapshot: getSnapshotFn(),
      onOpenDocument: getOpenDocumentFn(),
    }),
    fetchSource,
    document: doc,
    navigator: nav,
  });

  let screenshots = [];
  let customLogs = null; // When AI prunes logs, holds the pruned subset until user refreshes/resets.
  let qaItems = [];
  let aiAnalysis = null;
  let aiProposal = null;
  let preAiUndo = null;
  let aiSession = null;
  let aiModels = [];
  let aiBusy = false;
  let armedPublish = null;
  let armedWebhook = null;
  let publishing = false;
  let publishedCid = null;
  let pendingSubethaQuote = null;
  let qrPlayer = null;
  let qrOpen = false;
  let refreshRevision = 0;
  let latestStorageEstimate = null;
  let lastHandledPublishedCid = null;

  const ui = createDialog('Report bug or request feature', {
    id: 'feedback-dialog',
    document: doc,
    onClose: () => {
      qrPlayer?.stop();
      getAssistant()?.cancel?.();
      disarmPublish();
      pendingSubethaQuote = null;
    },
  });

  // 1. Report type & notes
  const formSection = element('div', null, { className: 'fk-feedback-section' }, doc);
  const kindRow = element('div', null, { className: 'fk-feedback-row', role: 'radiogroup', 'aria-label': 'Report type' }, doc);
  const bugRadio = element('input', null, { type: 'radio', name: 'feedback-kind', value: 'bug', id: 'feedback-kind-bug' }, doc);
  bugRadio.checked = true;
  const bugLabel = element('label', null, {}, doc); bugLabel.append(bugRadio, doc.createTextNode('Bug report'));
  const featRadio = element('input', null, { type: 'radio', name: 'feedback-kind', value: 'feature', id: 'feedback-kind-feature' }, doc);
  const featLabel = element('label', null, {}, doc); featLabel.append(featRadio, doc.createTextNode('Feature request'));
  kindRow.append(bugLabel, featLabel);

  const titleInput = element('input', null, { type: 'text', id: 'feedback-title', placeholder: 'Short title (e.g., Export fails on empty document)', 'aria-label': 'Report title', maxlength: String(REPORT_LIMITS.titleChars) }, doc);
  const summaryInput = element('input', null, { type: 'text', id: 'feedback-summary', placeholder: 'Optional concise summary', 'aria-label': 'Report summary', maxlength: String(REPORT_LIMITS.summaryChars) }, doc);
  const notesInput = element('textarea', null, { id: 'feedback-notes', rows: '4', placeholder: 'Describe what happened or what you would like added…', 'aria-label': 'Notes' }, doc);

  const detailsDisclosure = element('details', null, {}, doc);
  const stepsInput = element('textarea', null, { id: 'feedback-steps', rows: '2', placeholder: 'Steps to reproduce', 'aria-label': 'Steps to reproduce' }, doc);
  const expectedInput = element('textarea', null, { id: 'feedback-expected', rows: '2', placeholder: 'Expected behavior', 'aria-label': 'Expected behavior' }, doc);
  const actualInput = element('textarea', null, { id: 'feedback-actual', rows: '2', placeholder: 'Actual behavior', 'aria-label': 'Actual behavior' }, doc);
  const useCaseInput = element('textarea', null, { id: 'feedback-usecase', rows: '2', placeholder: 'Use case / motivation', 'aria-label': 'Use case' }, doc);
  const criteriaInput = element('textarea', null, { id: 'feedback-criteria', rows: '2', placeholder: 'Acceptance criteria', 'aria-label': 'Acceptance criteria' }, doc);
  detailsDisclosure.append(
    element('summary', 'Structured details (optional)', {}, doc),
    stepsInput, expectedInput, actualInput, useCaseInput, criteriaInput
  );
  formSection.append(kindRow, titleInput, summaryInput, notesInput, detailsDisclosure);

  // 2. Context, logs, screenshots & size breakdown
  const contextSection = element('div', null, { className: 'fk-feedback-section' }, doc);
  const sizeLine = element('p', '', { className: 'fk-entry-meta', id: 'feedback-size' }, doc);

  const includeDocCheckbox = element('input', null, { type: 'checkbox', id: 'feedback-include-doc' }, doc);
  let docCheckboxTouched = false;
  includeDocCheckbox.checked = Boolean(getSnapshotFn());
  const includeDocLabel = element('label', null, {}, doc);
  includeDocLabel.append(includeDocCheckbox, doc.createTextNode('Include current document snapshot'));
  includeDocLabel.hidden = !getSnapshotFn();

  const logRow = element('div', null, { className: 'fk-feedback-row' }, doc);
  const logFilter = element('select', null, { id: 'feedback-log-filter', 'aria-label': 'Console logs to include' }, doc);
  for (const [val, text] of [['all', 'All captured logs'], ['errors', 'Errors, warnings & network failures'], ['none', 'No console logs']]) {
    logFilter.append(element('option', text, { value: val }, doc));
  }
  const resetLogsBtn = element('button', 'Reset logs', { type: 'button', id: 'feedback-logs-reset' }, doc);
  resetLogsBtn.hidden = true;
  logRow.append(logFilter, resetLogsBtn);

  const logsDisclosure = element('details', null, {}, doc);
  const logsSummary = element('summary', 'Captured console & error logs (0)', {}, doc);
  const logsPreview = element('pre', '', { id: 'feedback-logs-preview' }, doc);
  logsDisclosure.append(logsSummary, logsPreview);

  const envDisclosure = element('details', null, {}, doc);
  const envPreview = element('pre', '', { id: 'feedback-env-preview' }, doc);
  envDisclosure.append(element('summary', 'Version & environment info', {}, doc), envPreview);

  // Screenshots
  const shotBar = element('div', null, { className: 'fk-feedback-row' }, doc);
  const shotUpload = element('input', null, { type: 'file', accept: 'image/*', multiple: true, id: 'feedback-shot-upload', 'aria-label': 'Upload screenshot' }, doc);
  const shotUploadLabel = element('label', 'Add screenshot', {}, doc); shotUploadLabel.append(shotUpload);
  const shotScreenBtn = element('button', 'Capture screen', { type: 'button', id: 'feedback-shot-screen' }, doc);
  shotScreenBtn.hidden = !nav?.mediaDevices?.getDisplayMedia;
  const shotAppBtn = element('button', 'Capture app view', { type: 'button', id: 'feedback-shot-app' }, doc);
  shotAppBtn.hidden = typeof captureScreenshot !== 'function';
  shotBar.append(shotUploadLabel, shotScreenBtn, shotAppBtn);
  const shotHint = element('p', 'Tip: paste (Ctrl/Cmd+V) or drag-and-drop screenshots here. Use Annotate / Redact to black out sensitive info.', { className: 'fk-entry-meta' }, doc);
  const shotList = element('div', null, { className: 'fk-screenshot-list', id: 'feedback-shots' }, doc);

  contextSection.append(sizeLine, includeDocLabel, logRow, logsDisclosure, envDisclosure, shotBar, shotHint, shotList);

  // 3. AI Assistant section (live AI when createAi() is active, or zero-network paste handoff by default)
  const aiSection = element('div', null, { className: 'fk-feedback-section fk-feedback-ai' }, doc);
  let aiPicker, aiDestination, aiCostInput, aiConsentLabel, aiConsentCheckbox, aiPromptDetails, aiPromptPre;
  let aiPasteBox, aiCopyPromptBtn, aiReplyInput, aiReviewPasteBtn;
  let aiAnalyzeBtn, aiOptimizeBtn, aiCancelBtn, aiUndoBtn, aiStatus, aiQaArea, aiProposalArea;
  if (customAssistant !== false) {
    aiSection.append(element('h3', 'AI report assistant (optional)', {}, doc));
    aiPicker = element('select', null, { id: 'feedback-ai-model', 'aria-label': 'AI model for report assistant' }, doc);
    aiDestination = element('p', '', { className: 'fk-ai-destination' }, doc);
    aiCostInput = element('input', null, { type: 'number', min: '0', step: '0.01', value: '0', 'aria-label': 'Maximum cost for unknown price (USD)' }, doc);
    aiCostInput.hidden = true;
    aiConsentLabel = element('label', '', {}, doc);
    aiConsentCheckbox = element('input', null, { type: 'checkbox', id: 'feedback-ai-consent', 'aria-label': 'Allow sending redacted report text to AI' }, doc);
    aiConsentLabel.append(aiConsentCheckbox, doc.createTextNode(' Allow sending redacted report text (no raw screenshot bytes) to the destination above.'));
    aiPromptDetails = element('details', null, {}, doc);
    aiPromptPre = element('pre', '', {}, doc);
    aiPromptDetails.append(element('summary', 'What will be sent to AI', {}, doc), aiPromptPre);

    const aiActions = element('div', null, { className: 'fk-feedback-row' }, doc);
    aiAnalyzeBtn = element('button', 'Check completeness (AI)', { type: 'button', id: 'feedback-ai-analyze' }, doc);
    aiOptimizeBtn = element('button', 'Optimize & prune (AI)', { type: 'button', id: 'feedback-ai-optimize' }, doc);
    aiCancelBtn = element('button', 'Cancel AI', { type: 'button' }, doc); aiCancelBtn.hidden = true;
    aiUndoBtn = element('button', 'Undo AI edits', { type: 'button', id: 'feedback-ai-undo' }, doc); aiUndoBtn.hidden = true;
    aiActions.append(aiAnalyzeBtn, aiOptimizeBtn, aiCancelBtn, aiUndoBtn);

    aiPasteBox = element('div', null, { className: 'fk-ai-paste' }, doc); aiPasteBox.hidden = true;
    aiCopyPromptBtn = element('button', 'Copy AI prompt', { type: 'button', id: 'feedback-ai-copy-prompt' }, doc);
    aiReplyInput = element('textarea', null, { id: 'feedback-ai-paste-reply', rows: '4', placeholder: 'Paste JSON reply from your chat…', 'aria-label': 'Paste AI JSON reply' }, doc);
    aiReviewPasteBtn = element('button', 'Review pasted reply', { type: 'button', id: 'feedback-ai-review-paste' }, doc);
    aiPasteBox.append(aiCopyPromptBtn, aiReplyInput, aiReviewPasteBtn);

    aiStatus = element('p', '', { role: 'status', id: 'feedback-ai-status' }, doc);
    aiQaArea = element('div', null, { className: 'fk-entries', id: 'feedback-ai-qa' }, doc);
    aiProposalArea = element('div', null, { className: 'fk-entries', id: 'feedback-ai-proposal' }, doc);
    aiSection.append(aiPicker, aiDestination, aiCostInput, aiConsentLabel, aiPromptDetails, aiActions, aiPasteBox, aiStatus, aiQaArea, aiProposalArea);
  } else {
    aiSection.hidden = true;
  }

  // 4. Export & Share section
  const exportSection = element('div', null, { className: 'fk-feedback-section' }, doc);
  exportSection.append(element('h3', 'Save & share report', {}, doc));
  const statusEl = element('p', '', { role: 'status', id: 'feedback-status' }, doc);
  const publishedEl = element('div', null, { className: 'fk-feedback-published', id: 'feedback-published' }, doc);

  const exportButtons = element('div', null, { className: 'fk-feedback-row' }, doc);
  const publishBtn = element('button', 'Save to HashBin (256t)', { type: 'button', id: 'feedback-publish' }, doc);
  const copyMdBtn = element('button', 'Copy Markdown', { type: 'button', id: 'feedback-copy-md' }, doc);
  const copyRichBtn = element('button', 'Copy rich summary', { type: 'button', id: 'feedback-copy-rich' }, doc);
  const copyJsonBtn = element('button', 'Copy JSON', { type: 'button', id: 'feedback-copy-json' }, doc);
  const qrToggleBtn = element('button', 'QR code sequence', { type: 'button', id: 'feedback-qr-toggle' }, doc);
  const downloadZipBtn = element('button', 'Download ZIP', { type: 'button', id: 'feedback-download-zip' }, doc);
  const downloadBtn = element('button', 'Download JSON', { type: 'button', id: 'feedback-download' }, doc);
  const ghBtn = element('button', 'Open GitHub Issue ↗', { type: 'button', id: 'feedback-github' }, doc);
  const gistBtn = element('button', 'Open GitHub Gist ↗', { type: 'button', id: 'feedback-gist' }, doc);
  const webShareBtn = element('button', 'Share…', { type: 'button', id: 'feedback-webshare' }, doc);
  webShareBtn.hidden = typeof nav?.share !== 'function';
  const mailtoBtn = element('button', 'Email (mailto:)', { type: 'button', id: 'feedback-mailto' }, doc);
  const subethaBtn = element('button', 'Send via Subetha', { type: 'button', id: 'feedback-subetha' }, doc);
  const webhookBtn = element('button', 'Send to endpoint', { type: 'button', id: 'feedback-webhook' }, doc);
  const viewerBtn = element('button', 'Inspect / Receive report…', { type: 'button', id: 'feedback-open-viewer' }, doc);

  exportButtons.append(
    publishBtn, copyMdBtn, copyRichBtn, copyJsonBtn, qrToggleBtn,
    downloadZipBtn, downloadBtn, ghBtn, gistBtn, webShareBtn, mailtoBtn,
    subethaBtn, webhookBtn, viewerBtn
  );

  const qrArea = element('div', null, { className: 'fk-feedback-qr-area', id: 'feedback-qr-area' }, doc);
  qrArea.hidden = true;
  const qrIncludeShots = element('input', null, { type: 'checkbox', id: 'feedback-qr-include-shots' }, doc);
  const qrIncludeShotsLabel = element('label', null, {}, doc);
  qrIncludeShotsLabel.append(qrIncludeShots, doc.createTextNode('Include screenshots in QR sequence (may require many frames)'));
  const qrPlayerHost = element('div', null, {}, doc);
  qrArea.append(qrIncludeShotsLabel, qrPlayerHost);

  exportSection.append(exportButtons, publishedEl, statusEl, qrArea);
  ui.body.append(formSection, contextSection, aiSection, exportSection);

  function syncCapabilities() {
    const liveStore = getStore();
    if (!armedPublish && !publishing) {
      publishBtn.disabled = !liveStore?.clientId;
      publishBtn.title = liveStore?.clientId ? '' : 'HashBin saving needs a registered client ID.';
    }
    const hasSnap = Boolean(getSnapshotFn());
    includeDocLabel.hidden = !hasSnap;
    if (hasSnap && !docCheckboxTouched) includeDocCheckbox.checked = true;
    ghBtn.hidden = !getConfig()?.repo;
    const liveServices = getServices();
    subethaBtn.hidden = !(liveServices?.available && liveServices?.subetha);
    const hook = getWebhookUrl();
    webhookBtn.hidden = !hook;
    if (hook && !armedWebhook) {
      try { webhookBtn.title = `Send report to ${new URL(hook).origin}`; } catch { webhookBtn.title = ''; }
    }
  }
  syncCapabilities();

  function currentKind() { return featRadio.checked ? 'feature' : 'bug'; }

  function updateDetailVisibility() {
    const isFeature = currentKind() === 'feature';
    stepsInput.hidden = expectedInput.hidden = actualInput.hidden = isFeature;
    useCaseInput.hidden = criteriaInput.hidden = !isFeature;
  }

  function currentLogs() {
    if (customLogs !== null) return customLogs;
    const activeCollector = getCollector();
    if (!activeCollector) return [];
    const mode = logFilter.value;
    if (mode === 'none') return [];
    if (mode === 'errors') return activeCollector.entries({ levels: ['error', 'warn', 'exception', 'rejection', 'network'] });
    return activeCollector.entries();
  }

  function currentAnswers() {
    const out = [...qaItems];
    if (aiQaArea) {
      for (const field of aiQaArea.querySelectorAll('textarea[data-question]')) {
        const answer = field.value.trim();
        const question = field.dataset.question;
        if (question && answer && !out.some(p => p.question === question && p.answer === answer)) {
          out.push({ question, answer });
        }
      }
    }
    return out;
  }

  function buildDraft() {
    const cfg = getConfig();
    const liveType = getType();
    const liveUrlState = getUrlState();
    const snapFn = getSnapshotFn();
    const activeCollector = getCollector();
    const { app, environment } = collectEnvironment({
      config: cfg,
      appVersion,
      kitVersion,
      offlineStatus: getOfflineStatus(),
      storageEstimate: latestStorageEstimate,
      href: win?.location?.href ?? '',
      document: doc,
      window: win,
      navigator: nav,
    });
    let documentBlock = { included: false };
    if (includeDocCheckbox.checked && snapFn) {
      try {
        const snap = snapFn();
        const docs = liveType ? createDocuments(liveType, cfg?.maxBytes) : null;
        const envelope = docs ? docs.serialize(snap) : JSON.stringify(snap);
        const docCid = getDocumentCid?.() ?? null;
        const link = liveUrlState ? liveUrlState.build(snap).href : null;
        documentBlock = {
          included: true,
          envelope,
          ...(docCid ? { cid: docCid } : {}),
          ...(link && link.length <= 2048 ? { url: link } : {}),
        };
      } catch (error) {
        statusEl.textContent = `Document snapshot skipped: ${error.message}`;
      }
    }
    let extra;
    if (typeof getExtra === 'function') {
      try { extra = getExtra(); } catch { extra = undefined; }
    }
    const details = {};
    if (currentKind() === 'bug') {
      if (stepsInput.value.trim()) details.stepsToReproduce = stepsInput.value.trim();
      if (expectedInput.value.trim()) details.expected = expectedInput.value.trim();
      if (actualInput.value.trim()) details.actual = actualInput.value.trim();
    } else {
      if (useCaseInput.value.trim()) details.useCase = useCaseInput.value.trim();
      if (criteriaInput.value.trim()) details.acceptanceCriteria = criteriaInput.value.trim();
    }
    const collectorRedactions = logFilter.value !== 'none' && activeCollector?.redactions ? activeCollector.redactions() : null;
    return normalizeReport({
      kind: currentKind(),
      title: titleInput.value.trim(),
      summary: summaryInput.value.trim(),
      notes: notesInput.value,
      details,
      app,
      environment,
      document: documentBlock,
      logs: currentLogs(),
      screenshots,
      qa: currentAnswers(),
      ...(collectorRedactions?.count ? { redactions: collectorRedactions } : {}),
      ...(extra !== undefined ? { extra } : {}),
    }, { maxBytes: cfg?.maxBytes, redact: true });
  }

  function disarmPublish() {
    armedPublish = null;
    armedWebhook = null;
    pendingSubethaQuote = null;
    const liveStore = getStore();
    publishBtn.textContent = 'Save to HashBin (256t)';
    publishBtn.disabled = !liveStore?.clientId;
    if (!subethaBtn.hidden) subethaBtn.textContent = 'Send via Subetha';
    if (!webhookBtn.hidden) webhookBtn.textContent = 'Send to endpoint';
  }

  function renderPublished(cidValue) {
    publishedCid = cidValue;
    publishedEl.replaceChildren();
    if (!cidValue) return;
    const url = report256tUrl(cidValue, { contentBase: contentBase() });
    const link = element('a', url, { href: url, target: '_blank', rel: 'noopener noreferrer' }, doc);
    const copy = element('button', 'Copy 256t link', { type: 'button' }, doc);
    copy.onclick = () => nav?.clipboard?.writeText(url).then(() => { statusEl.textContent = '256t link copied.'; }, e => { statusEl.textContent = e.message; });
    publishedEl.append(element('strong', 'Saved to 256t: ', {}, doc), link, copy);
    const baseHref = win?.location?.href || getConfig()?.canonicalOrigin || '';
    if (baseHref) {
      try {
        const viewerHref = reportViewerUrl(cidValue, { baseUrl: baseHref });
        const copyViewer = element('button', 'Copy viewer link', { type: 'button', id: 'feedback-copy-viewer-link' }, doc);
        copyViewer.onclick = () => nav?.clipboard?.writeText(viewerHref).then(() => { statusEl.textContent = 'App report-viewer link copied.'; }, e => { statusEl.textContent = e.message; });
        publishedEl.append(copyViewer);
      } catch { /* ignore non-http base */ }
    }
  }

  function renderScreenshots() {
    shotList.replaceChildren();
    screenshots.forEach((shot, idx) => {
      const card = element('div', null, { className: 'fk-screenshot-card' }, doc);
      const img = element('img', null, { src: `data:${shot.mime};base64,${shot.data}`, alt: shot.caption || shot.name }, doc);
      const caption = element('input', null, { type: 'text', value: shot.caption ?? '', placeholder: 'Optional caption', 'aria-label': `Caption for ${shot.name}` }, doc);
      caption.oninput = () => { screenshots[idx].caption = caption.value; changed(); };
      const meta = element('p', `${shot.name}${shot.width && shot.height ? ` · ${shot.width}×${shot.height}` : ''} · ${formatBytes(shot.bytes)}`, { className: 'fk-entry-meta' }, doc);
      const actions = element('div', null, { className: 'fk-entry-actions' }, doc);
      const annotateBtn = element('button', 'Annotate / Redact', { type: 'button', className: 'fk-screenshot-annotate' }, doc);
      annotateBtn.onclick = () => {
        try {
          openScreenshotAnnotator(screenshots[idx], {
            document: doc,
            onSave: updated => {
              screenshots[idx] = updated;
              renderScreenshots();
              changed();
              statusEl.textContent = `Updated ${updated.name} (${formatBytes(updated.bytes)}).`;
            },
          });
        } catch (error) { statusEl.textContent = error.message; }
      };
      const remove = element('button', 'Remove', { type: 'button' }, doc);
      remove.onclick = () => { screenshots.splice(idx, 1); renderScreenshots(); changed(); };
      actions.append(annotateBtn, remove);
      card.append(img, meta, caption, actions);
      shotList.append(card);
    });
  }

  function refreshPreview() {
    try {
      const draft = buildDraft();
      const breakdown = reportSizeBreakdown(draft);
      const parts = [
        `Bundle: ${formatBytes(breakdown.total)}`,
        draft.document.included ? `doc ${formatBytes(breakdown.sections.document)}` : null,
        `logs ${draft.logs.length} (${formatBytes(breakdown.sections.logs)})`,
        `screenshots ${draft.screenshots.length} (${formatBytes(breakdown.sections.screenshots)})`,
        draft.redactions?.count ? `auto-redacted ${draft.redactions.count} secret${draft.redactions.count === 1 ? '' : 's'}` : null,
      ].filter(Boolean);
      sizeLine.textContent = parts.join(' · ');
      logsSummary.textContent = `Captured console & error logs (${draft.logs.length}${customLogs !== null ? ', AI-pruned' : ''})`;
      logsPreview.textContent = draft.logs.length
        ? draft.logs.map(l => `${l.at} [${l.level.toUpperCase()}]${l.source ? ` [${l.source}]` : ''} ${l.message}`).join('\n')
        : 'No logs captured.';
      envPreview.textContent = JSON.stringify({ app: draft.app, environment: draft.environment, ...(draft.extra !== undefined ? { extra: draft.extra } : {}) }, null, 2);
      resetLogsBtn.hidden = customLogs === null;
      if (qrOpen) void refreshQr();
    } catch (error) {
      sizeLine.textContent = error.message;
    }
  }

  function changed() {
    disarmPublish();
    publishedCid = null;
    publishedEl.replaceChildren();
    refreshPreview();
    if (getAssistant()) refreshAiDestination();
  }

  async function refreshQr() {
    const cfg = getConfig();
    if (!qrPlayer) {
      qrPlayer = createQrSequencePlayer({
        container: qrPlayerHost,
        slug: cfg?.slug || 'report',
        onPresetChange: () => { void refreshQr(); },
        document: doc,
        window: win,
      });
    }
    const current = ++refreshRevision;
    try {
      const draft = buildDraft();
      const omitScreenshots = !qrIncludeShots.checked;
      const { payload } = await serializeReport(draft, { maxBytes: cfg?.maxBytes, omitScreenshots, redact: true });
      if (current !== refreshRevision) return;
      await qrPlayer.setPayload(payload, { preset: qrPlayer.presetSelect.value, autoPlay: true });
    } catch (error) {
      if (current === refreshRevision) statusEl.textContent = error.message;
    }
  }

  async function addImageFiles(files) {
    for (const file of files) {
      if (screenshots.length >= REPORT_LIMITS.screenshots) {
        statusEl.textContent = `At most ${REPORT_LIMITS.screenshots} screenshots can be attached.`;
        break;
      }
      try {
        statusEl.textContent = `Processing ${file.name || 'screenshot'}…`;
        const shot = await processScreenshotBlob(file, { name: file.name, document: doc });
        screenshots.push(shot);
        renderScreenshots();
        changed();
        statusEl.textContent = `Attached ${shot.name} (${formatBytes(shot.bytes)}).`;
      } catch (error) { statusEl.textContent = error.message; }
    }
  }

  // Event wiring for form & context controls
  for (const input of [bugRadio, featRadio]) input.onchange = () => { updateDetailVisibility(); changed(); };
  for (const input of [titleInput, summaryInput, notesInput, stepsInput, expectedInput, actualInput, useCaseInput, criteriaInput]) input.oninput = changed;
  includeDocCheckbox.onchange = () => { docCheckboxTouched = true; changed(); };
  logFilter.onchange = () => { customLogs = null; changed(); };
  resetLogsBtn.onclick = () => { customLogs = null; changed(); };

  shotUpload.onchange = () => {
    const files = [...(shotUpload.files ?? [])];
    shotUpload.value = '';
    if (files.length) void addImageFiles(files);
  };
  shotScreenBtn.onclick = async () => {
    if (screenshots.length >= REPORT_LIMITS.screenshots) { statusEl.textContent = `At most ${REPORT_LIMITS.screenshots} screenshots can be attached.`; return; }
    shotScreenBtn.disabled = true;
    try {
      const shot = await captureDisplayScreenshot({ document: doc, navigator: nav });
      screenshots.push(shot);
      renderScreenshots();
      changed();
      statusEl.textContent = `Captured screen (${formatBytes(shot.bytes)}).`;
    } catch (error) { statusEl.textContent = error.message; }
    finally { shotScreenBtn.disabled = false; }
  };
  shotAppBtn.onclick = async () => {
    if (screenshots.length >= REPORT_LIMITS.screenshots) { statusEl.textContent = `At most ${REPORT_LIMITS.screenshots} screenshots can be attached.`; return; }
    shotAppBtn.disabled = true;
    try {
      const shot = await captureAppScreenshot(captureScreenshot, { document: doc });
      screenshots.push(shot);
      renderScreenshots();
      changed();
      statusEl.textContent = `Captured app view (${formatBytes(shot.bytes)}).`;
    } catch (error) { statusEl.textContent = error.message; }
    finally { shotAppBtn.disabled = false; }
  };

  ui.dialog.addEventListener('paste', event => {
    const img = [...(event.clipboardData?.items ?? [])].find(item => item.type.startsWith('image/'))?.getAsFile();
    if (img) { event.preventDefault(); void addImageFiles([img]); }
  });
  ui.dialog.addEventListener('dragover', event => event.preventDefault());
  ui.dialog.addEventListener('drop', event => {
    event.preventDefault();
    const imgs = [...(event.dataTransfer?.files ?? [])].filter(f => f.type.startsWith('image/'));
    if (imgs.length) void addImageFiles(imgs);
  });

  // AI assistant wiring (live createAi() or zero-network paste handoff)
  const selectedAiModel = () => aiModels.find(m => m.ref === aiPicker?.value) ?? null;

  async function refreshAiModels() {
    const active = getAssistant();
    if (!active || !aiPicker) return;
    const prev = aiPicker.value;
    aiModels = await active.ai.models({ capability: 'generate' });
    aiPicker.replaceChildren();
    for (const model of aiModels) {
      aiPicker.append(element('option', `${model.name ?? model.ref}${model.pinned ? '' : ' (unpinned)'}`, { value: model.ref }, doc));
    }
    if (aiModels.some(m => m.ref === prev)) aiPicker.value = prev;
    refreshAiDestination();
  }

  function refreshAiDestination() {
    const active = getAssistant();
    if (!active || !aiPicker) return;
    const model = selectedAiModel();
    const isPaste = Boolean(model?.ref?.startsWith('paste:')) || active.mode === 'paste';
    aiConsentCheckbox.checked = false;
    aiConsentLabel.hidden = isPaste;
    aiCostInput.hidden = isPaste || Boolean(model?.prices);
    aiPasteBox.hidden = !isPaste;
    aiDestination.textContent = model
      ? isPaste
        ? `${model.destination}. No network requests or API keys are used.`
        : `${model.destination} · review and consent before sending.`
      : 'Choose an enabled AI model.';
  }

  function renderAnalysis(analysis) {
    aiAnalysis = analysis;
    aiQaArea.replaceChildren();
    const card = element('div', null, { className: 'fk-entry' }, doc);
    card.append(element('strong', analysis.completeness === 'ready' ? 'AI check: looks ready to export' : 'AI check: additional details would help', {}, doc));
    if (analysis.missingContext.length) {
      card.append(element('p', `Missing context: ${analysis.missingContext.join('; ')}`, { className: 'fk-entry-meta' }, doc));
    }
    if (analysis.privacyWarnings.length) {
      for (const warn of analysis.privacyWarnings) {
        card.append(element('p', `Privacy warning (${warn.location}): ${warn.reason}${warn.excerpt ? ` — "${warn.excerpt}"` : ''}`, { className: 'fk-entry-meta' }, doc));
      }
    }
    for (const q of analysis.questions) {
      const wrap = element('div', null, { className: 'fk-feedback-qa-item' }, doc);
      wrap.append(element('p', q.question, {}, doc));
      if (q.reason) wrap.append(element('p', q.reason, { className: 'fk-entry-meta' }, doc));
      const answer = element('textarea', null, { rows: '2', placeholder: q.placeholder || 'Your answer (optional)', 'data-question': q.question, 'aria-label': q.question }, doc);
      answer.oninput = changed;
      wrap.append(answer);
      card.append(wrap);
    }
    aiQaArea.append(card);
  }

  function renderProposal(result) {
    aiProposal = result;
    aiProposalArea.replaceChildren();
    const { proposal, stats } = result;
    const card = element('div', null, { className: 'fk-entry' }, doc);
    card.append(element('strong', 'AI optimization proposal (review before applying)', {}, doc));
    card.append(element('p', `Proposed title: ${proposal.title || '(unchanged)'}`, {}, doc));
    if (proposal.summary) card.append(element('p', `Proposed summary: ${proposal.summary}`, { className: 'fk-entry-meta' }, doc));
    const statParts = [
      `Logs: ${stats.logsBefore} → ${stats.logsAfter} (${stats.logsPruned} pruned)`,
      stats.redactionsApplied ? `${stats.redactionsApplied} redaction${stats.redactionsApplied === 1 ? '' : 's'}` : null,
      stats.bytesSaved > 0 ? `saves ${formatBytes(stats.bytesSaved)}` : null,
    ].filter(Boolean);
    card.append(element('p', statParts.join(' · '), { className: 'fk-entry-meta' }, doc));
    if (proposal.prunedReason) card.append(element('p', `Pruning note: ${proposal.prunedReason}`, { className: 'fk-entry-meta' }, doc));
    if (proposal.documentReason) card.append(element('p', `Document note: ${proposal.documentReason}`, { className: 'fk-entry-meta' }, doc));

    const actions = element('div', null, { className: 'fk-entry-actions' }, doc);
    const applyBtn = element('button', 'Apply AI suggestions', { type: 'button', id: 'feedback-ai-apply' }, doc);
    const dismissBtn = element('button', 'Dismiss', { type: 'button' }, doc);
    applyBtn.onclick = () => {
      preAiUndo = {
        title: titleInput.value, summary: summaryInput.value, notes: notesInput.value,
        steps: stepsInput.value, expected: expectedInput.value, actual: actualInput.value,
        useCase: useCaseInput.value, criteria: criteriaInput.value,
        includeDoc: includeDocCheckbox.checked,
        customLogs: customLogs ? customLogs.map(l => ({ ...l })) : null,
        screenshots: screenshots.map(s => ({ ...s })),
        qaItems: qaItems.map(p => ({ ...p })),
      };
      const updated = result.preview;
      titleInput.value = updated.title;
      summaryInput.value = updated.summary ?? '';
      notesInput.value = updated.notes;
      stepsInput.value = updated.details?.stepsToReproduce ?? '';
      expectedInput.value = updated.details?.expected ?? '';
      actualInput.value = updated.details?.actual ?? '';
      useCaseInput.value = updated.details?.useCase ?? '';
      criteriaInput.value = updated.details?.acceptanceCriteria ?? '';
      includeDocCheckbox.checked = Boolean(updated.document?.included);
      customLogs = updated.logs.map(l => ({ ...l }));
      screenshots = updated.screenshots.map(s => ({ ...s }));
      qaItems = (updated.qa ?? []).map(p => ({ ...p }));
      aiProposal = null;
      aiProposalArea.replaceChildren();
      aiQaArea.replaceChildren();
      aiUndoBtn.hidden = false;
      renderScreenshots();
      changed();
      aiStatus.textContent = 'AI suggestions applied. You can undo or edit before saving.';
    };
    dismissBtn.onclick = () => { aiProposal = null; aiProposalArea.replaceChildren(); aiStatus.textContent = 'AI proposal dismissed.'; };
    actions.append(applyBtn, dismissBtn);
    card.append(actions);
    aiProposalArea.append(card);
  }

  if (customAssistant !== false) {
    aiPicker.onchange = refreshAiDestination;
    async function runAiAction(kind) {
      const active = getAssistant();
      if (aiBusy || !active) return;
      const model = selectedAiModel();
      if (!model) { aiStatus.textContent = 'Choose an enabled AI model first.'; return; }
      const draft = buildDraft();
      if (model.ref.startsWith('paste:') || active.mode === 'paste') {
        try {
          aiSession = kind === 'analyze'
            ? await active.prepareAnalysis(draft)
            : await active.prepareOptimization(draft, currentAnswers());
          aiPromptPre.textContent = aiSession.prompt;
          aiStatus.textContent = `Prompt ready (${formatBytes(new TextEncoder().encode(aiSession.prompt).byteLength)}). Copy it, run in your chat, and paste the JSON reply below.`;
        } catch (error) { aiStatus.textContent = error.message; }
        return;
      }
      if (!aiConsentCheckbox.checked) {
        aiStatus.textContent = 'Review the destination and check the consent box first.';
        return;
      }
      aiBusy = true;
      aiAnalyzeBtn.disabled = aiOptimizeBtn.disabled = true;
      aiCancelBtn.hidden = false;
      aiStatus.textContent = kind === 'analyze' ? 'Analyzing report completeness…' : 'Optimizing and pruning report…';
      try {
        active.ai.consent(model.destination, true);
        const opts = {
          report: draft,
          model: model.ref,
          ...(model.prices ? {} : { confirmedCost: Number(aiCostInput.value) }),
        };
        if (kind === 'analyze') {
          const res = await active.analyze(opts);
          aiPromptPre.textContent = res.session.prompt;
          renderAnalysis(res);
          aiStatus.textContent = 'Completeness check ready. Answer any helpful questions, then optionally Optimize & prune.';
        } else {
          const res = await active.optimize({ ...opts, answers: currentAnswers() });
          aiPromptPre.textContent = res.session.prompt;
          renderProposal(res);
          aiStatus.textContent = 'Optimization ready. Review changes before applying.';
        }
      } catch (error) {
        aiStatus.textContent = error.message;
      } finally {
        aiBusy = false;
        aiAnalyzeBtn.disabled = aiOptimizeBtn.disabled = false;
        aiCancelBtn.hidden = true;
      }
    }

    aiAnalyzeBtn.onclick = () => { void runAiAction('analyze'); };
    aiOptimizeBtn.onclick = () => { void runAiAction('optimize'); };
    aiCancelBtn.onclick = () => { getAssistant()?.cancel?.(); aiStatus.textContent = 'AI request cancelled.'; };
    aiCopyPromptBtn.onclick = async () => {
      if (!aiSession) { aiStatus.textContent = 'Click Check completeness or Optimize & prune first to prepare a prompt.'; return; }
      try {
        await nav?.clipboard?.writeText(aiSession.prompt);
        aiStatus.textContent = 'AI prompt copied. Paste the JSON reply below and click Review pasted reply.';
      } catch (error) { aiStatus.textContent = error.message; }
    };
    aiReviewPasteBtn.onclick = () => {
      const active = getAssistant();
      if (!aiSession || !active) { aiStatus.textContent = 'Prepare a prompt first.'; return; }
      try {
        if (aiSession.kind === 'analyze') {
          renderAnalysis(active.reviewAnalysis(aiSession, aiReplyInput.value));
          aiStatus.textContent = 'Pasted analysis reviewed.';
        } else {
          renderProposal(active.reviewOptimization(aiSession, aiReplyInput.value));
          aiStatus.textContent = 'Pasted optimization reviewed. Apply explicitly if it looks good.';
        }
      } catch (error) { aiStatus.textContent = error.message; }
    };
    aiUndoBtn.onclick = () => {
      if (!preAiUndo) return;
      const prev = preAiUndo; preAiUndo = null;
      titleInput.value = prev.title; summaryInput.value = prev.summary; notesInput.value = prev.notes;
      stepsInput.value = prev.steps; expectedInput.value = prev.expected; actualInput.value = prev.actual;
      useCaseInput.value = prev.useCase; criteriaInput.value = prev.criteria;
      includeDocCheckbox.checked = prev.includeDoc;
      customLogs = prev.customLogs; screenshots = prev.screenshots; qaItems = prev.qaItems;
      aiUndoBtn.hidden = true;
      renderScreenshots();
      changed();
      aiStatus.textContent = 'AI edits undone.';
    };
  }

  // Export button handlers
  publishBtn.onclick = () => {
    const liveStore = getStore();
    if (publishing || !liveStore?.clientId) return;
    const cfg = getConfig();
    if (!armedPublish) {
      publishBtn.disabled = true;
      statusEl.textContent = 'Preparing 256t report bundle…';
      Promise.all([serializeReport(buildDraft(), { maxBytes: cfg?.maxBytes }), liveStore.init()]).then(([bundle]) => {
        armedPublish = {
          payload: bundle.payload,
          cid: bundle.cid,
          fileName: reportFileName(bundle.report, bundle.cid),
          contentType: 'application/json',
        };
        publishBtn.textContent = 'Approve on HashBin';
        publishBtn.disabled = false;
        statusEl.textContent = `Ready (${formatBytes(bundle.bytes)}). Anyone with the 256t link or CID can read the whole report, including any document, logs, environment details and screenshots it holds; it is served from ${liveStore.hosts?.content ?? '256t.us'}. HashBin shows retention and price; click Approve on HashBin to publish.`;
      }, error => {
        statusEl.textContent = error.message;
        publishBtn.disabled = false;
      });
      return;
    }
    // Synchronous call inside click handler so popup is never blocked.
    try {
      const ctxPublish = armedPublish;
      const snapFn = getSnapshotFn();
      const snap = snapFn ? snapFn() : null;
      const pending = liveStore.publish(ctxPublish.payload, snap, { kind: 'report', cid: ctxPublish.cid, fileName: ctxPublish.fileName, contentType: ctxPublish.contentType });
      publishing = true;
      publishBtn.disabled = true;
      statusEl.textContent = 'Waiting for approval on HashBin…';
      pending.then(result => {
        if (result.redirected) return;
        renderPublished(result.cid);
        disarmPublish();
        statusEl.textContent = 'Report published to 256t.';
      }, error => {
        statusEl.textContent = error.message;
        disarmPublish();
      }).finally(() => { publishing = false; });
    } catch (error) {
      statusEl.textContent = error.message;
      disarmPublish();
    }
  };

  copyMdBtn.onclick = async () => {
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      await copyReportMarkdown(bundle.report, { cid: publishedCid, contentBase: contentBase(), clipboard: nav?.clipboard });
      statusEl.textContent = 'Markdown report copied to clipboard.';
    } catch (error) { statusEl.textContent = error.message; }
  };

  copyRichBtn.onclick = async () => {
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      let viewerHref = null;
      if (publishedCid) {
        try { viewerHref = reportViewerUrl(publishedCid, { baseUrl: win?.location?.href || getConfig()?.canonicalOrigin || '' }); } catch { /* ignore */ }
      }
      const res = await copyReportRich(bundle.report, { cid: publishedCid, contentBase: contentBase(), viewerUrl: viewerHref, clipboard: nav?.clipboard });
      statusEl.textContent = res.mode === 'rich' ? 'Rich HTML & Markdown summary copied.' : 'Markdown summary copied.';
    } catch (error) { statusEl.textContent = error.message; }
  };

  copyJsonBtn.onclick = async () => {
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      await copyReportJson(bundle.payload, { clipboard: nav?.clipboard });
      statusEl.textContent = `Full report JSON copied (${formatBytes(bundle.bytes)}, CID ${bundle.cid.slice(0, 14)}…).`;
    } catch (error) { statusEl.textContent = error.message; }
  };

  qrToggleBtn.onclick = () => {
    qrOpen = !qrOpen;
    qrArea.hidden = !qrOpen;
    if (qrOpen) {
      const shotBytes = screenshots.reduce((sum, s) => sum + s.bytes, 0);
      qrIncludeShots.checked = screenshots.length > 0 && shotBytes <= 10 * 1024;
      qrIncludeShotsLabel.hidden = screenshots.length === 0;
      void refreshQr();
    } else {
      qrPlayer?.stop();
    }
  };
  qrIncludeShots.onchange = () => { if (qrOpen) void refreshQr(); };

  downloadZipBtn.onclick = async () => {
    try {
      const cfg = getConfig();
      const bundle = await serializeReport(buildDraft(), { maxBytes: cfg?.maxBytes });
      const zip = buildReportZip(bundle.report, { cid: publishedCid ?? bundle.cid, contentBase: contentBase(), payload: bundle.payload, maxBytes: cfg?.maxBytes });
      download(new Blob([zip.bytes], { type: 'application/zip' }), zip.fileName);
      statusEl.textContent = `Downloaded ${zip.fileName} (${formatBytes(zip.bytes.byteLength)}, ${zip.files.length} files).`;
    } catch (error) { statusEl.textContent = error.message; }
  };

  downloadBtn.onclick = async () => {
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      download(new Blob([bundle.payload], { type: 'application/json' }), reportFileName(bundle.report, bundle.cid));
      statusEl.textContent = `Downloaded ${reportFileName(bundle.report, bundle.cid)} (${formatBytes(bundle.bytes)}).`;
    } catch (error) { statusEl.textContent = error.message; }
  };

  ghBtn.onclick = async () => {
    try {
      const cfg = getConfig();
      const bundle = await serializeReport(buildDraft(), { maxBytes: cfg?.maxBytes });
      const href = githubIssueUrl(bundle.report, { cid: publishedCid, contentBase: contentBase(), repo: cfg.repo });
      win?.open?.(href, '_blank', 'noopener,noreferrer');
      statusEl.textContent = publishedCid ? 'Opened GitHub Issue with 256t report link.' : 'Opened GitHub Issue (tip: publish to 256t or attach the ZIP/JSON file for full logs & screenshots).';
    } catch (error) { statusEl.textContent = error.message; }
  };

  gistBtn.onclick = async () => {
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      const res = await openGitHubGist(bundle.report, { cid: publishedCid, contentBase: contentBase(), clipboard: nav?.clipboard, window: win });
      statusEl.textContent = res.copied ? 'Markdown copied and opened GitHub Gist in a new tab.' : 'Opened GitHub Gist in a new tab.';
    } catch (error) { statusEl.textContent = error.message; }
  };

  webShareBtn.onclick = async () => {
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      const res = await shareReport(bundle.report, { cid: publishedCid, contentBase: contentBase(), payload: bundle.payload, fileName: reportFileName(bundle.report, bundle.cid), navigator: nav });
      statusEl.textContent = `Shared report (${res.mode}).`;
    } catch (error) {
      if (error?.name !== 'AbortError') statusEl.textContent = error.message;
    }
  };

  mailtoBtn.onclick = async () => {
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      const href = mailtoUrl(bundle.report, { cid: publishedCid, contentBase: contentBase(), to: getSupportEmail() });
      win?.open?.(href, '_blank', 'noopener,noreferrer');
      statusEl.textContent = 'Opened email draft.';
    } catch (error) { statusEl.textContent = error.message; }
  };

  subethaBtn.onclick = async () => {
    const liveServices = getServices();
    if (!liveServices?.available || !liveServices.subetha) return;
    const topic = getSubethaTopic();
    try {
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      if (!pendingSubethaQuote) {
        subethaBtn.disabled = true;
        statusEl.textContent = 'Quoting Subetha send…';
        const quoted = await quoteSubethaReport({ services: liveServices, topic, report: bundle.report, cid: publishedCid, contentBase: contentBase() });
        pendingSubethaQuote = { cost: quoted.quote.cost, bundle };
        subethaBtn.textContent = `Confirm Subetha send ($${Number(quoted.quote.cost ?? 0).toFixed(4)})`;
        subethaBtn.disabled = false;
        statusEl.textContent = `Quoted $${Number(quoted.quote.cost ?? 0).toFixed(4)} to notify topic "${topic}". Click again to confirm.`;
        return;
      }
      const { cost } = pendingSubethaQuote;
      pendingSubethaQuote = null;
      subethaBtn.disabled = true;
      const sent = await sendSubethaReport({ services: liveServices, topic, report: bundle.report, cid: publishedCid, contentBase: contentBase(), confirmedCost: cost });
      subethaBtn.textContent = 'Send via Subetha';
      subethaBtn.disabled = false;
      statusEl.textContent = `Notification sent via Subetha${sent?.id ? ` (id ${sent.id})` : ''}.`;
    } catch (error) {
      pendingSubethaQuote = null;
      subethaBtn.textContent = 'Send via Subetha';
      subethaBtn.disabled = false;
      statusEl.textContent = error.message;
    }
  };

  webhookBtn.onclick = async () => {
    const hookUrl = getWebhookUrl();
    if (!hookUrl) return;
    try {
      const origin = new URL(hookUrl).origin;
      const bundle = await serializeReport(buildDraft(), { maxBytes: getConfig()?.maxBytes });
      if (!armedWebhook) {
        armedWebhook = { bundle, hookUrl };
        webhookBtn.textContent = `Confirm send to ${origin}`;
        statusEl.textContent = `Ready to send redacted report (${formatBytes(bundle.bytes)}) to ${origin}. Click again to confirm.`;
        return;
      }
      armedWebhook = null;
      webhookBtn.disabled = true;
      statusEl.textContent = `Sending report to ${origin}…`;
      await submitReportWebhook(hookUrl, {
        report: bundle.report,
        cid: publishedCid,
        contentBase: contentBase(),
        headers: getWebhookHeaders(),
        fetchSource,
      });
      webhookBtn.textContent = 'Send to endpoint';
      webhookBtn.disabled = false;
      statusEl.textContent = `Report submitted to ${origin}.`;
    } catch (error) {
      armedWebhook = null;
      webhookBtn.textContent = 'Send to endpoint';
      webhookBtn.disabled = false;
      statusEl.textContent = error.message;
    }
  };

  viewerBtn.onclick = () => { ui.dialog.close(); viewer.open(); };

  function open({ kind = 'bug' } = {}) {
    button.closest?.('dialog')?.close?.();
    if (kind === 'feature') featRadio.checked = true;
    else bugRadio.checked = true;
    syncCapabilities();
    updateDetailVisibility();
    disarmPublish();
    refreshPreview();
    if (getAssistant()) void refreshAiModels();
    void collectAsyncEnvironment({ navigator: nav }).then(({ storage }) => {
      if (storage) {
        latestStorageEstimate = storage;
        if (ui.dialog.open) refreshPreview();
      }
    });
    ui.open();
    titleInput.focus();
  }

  let filledTitle = '', filledActual = '', errorAt = null;
  /**
   * Opens the form filled in with an error (src/feedback/on-error.js). Words the reader typed stay.
   * The document is left out unless they tick it: an error rarely needs it, and reports may be public.
   */
  function reportError(error, { doing = '', at = new Date().toISOString() } = {}) {
    const { title, text } = describeError(error, { doing });
    const details = `${text}\nAt: ${at}`;
    if (!titleInput.value.trim() || titleInput.value === filledTitle) titleInput.value = filledTitle = redactSensitive(title).text.slice(0, REPORT_LIMITS.titleChars);
    const typed = actualInput.value === filledActual ? '' : actualInput.value.trim();
    filledActual = redactSensitive(details).text;
    actualInput.value = typed ? `${typed}\n\n${filledActual}` : filledActual;
    if (errorAt === null && !docCheckboxTouched) { docCheckboxTouched = true; includeDocCheckbox.checked = false; }
    errorAt = at;
    if (logFilter.value === 'none') logFilter.value = 'errors';
    open();
    detailsDisclosure.open = true;
    notesInput.focus();
    statusEl.textContent = `The error is filled in. Add what you were doing if it helps, then choose how to send it${ghBtn.hidden ? '' : '; Open GitHub Issue files it with the developers'}. Nothing is sent until you do.`;
  }

  button.onclick = () => open();

  /** Handle a detached HashBin redirect result ({kind:'report', cid, error}). */
  async function published(result) {
    if (!result || result.kind !== 'report') return;
    if (result.error) { statusEl.textContent = result.error; return; }
    if (result.cid && result.cid !== lastHandledPublishedCid) {
      lastHandledPublishedCid = result.cid;
      renderPublished(result.cid);
      statusEl.textContent = `Report saved to 256t: ${report256tUrl(result.cid, { contentBase: contentBase() })}`;
      ui.open();
    }
  }

  function setAssistant(nextAssistant) {
    customAssistant = nextAssistant === false ? false : (nextAssistant ?? null);
    if (aiSection) aiSection.hidden = customAssistant === false;
    if (getAssistant()) void refreshAiModels();
  }

  const unsubscribeRuntime = onRuntimeChange((_ctx, change) => {
    syncCapabilities();
    if (change === 'ai' && getAssistant()) void refreshAiModels();
  }, doc);

  const api = Object.freeze({
    button,
    dialog: ui.dialog,
    viewer,
    open,
    reportError,
    openViewer: cidVal => viewer.open(cidVal),
    published,
    buildDraft,
    setAssistant,
    refreshModels: refreshAiModels,
    destroy() {
      unsubscribeRuntime();
      unregisterFeedbackPanel(api, doc);
      qrPlayer?.destroy();
      getAssistant()?.cancel?.();
      viewer.destroy();
      ui.destroy();
      button.remove();
    },
  });

  registerFeedbackPanel(api, { explicit: !isDefault }, doc);

  // Auto-open the verified Report Viewer when the page was opened with ?report=<cid>.
  if (autoOpenReport && win?.location?.search) {
    try {
      const params = new URLSearchParams(win.location.search);
      if (params.has('report')) {
        const rawCid = (params.get('report') ?? '').trim();
        if (isCID(rawCid)) {
          queueMicrotask(() => { if (ui.dialog.isConnected) viewer.open(rawCid); });
        } else {
          queueMicrotask(() => {
            if (ui.dialog.isConnected) {
              viewer.open();
              void viewer.loadByCid(rawCid);
            }
          });
        }
      }
    } catch { /* ignore invalid search */ }
  }

  return api;
}
