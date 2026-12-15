import { fetchJSON as requestJSON } from './api';

export type TransferHealthStatus =
  | 'stopped'
  | 'starting'
  | 'running'
  | 'stopping'
  | 'binary_missing'
  | 'locked'
  | 'failed'
  | 'unavailable';

export type TransferJobStatus =
  | 'processing'
  | 'cancelling'
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'unknown';

export function transferHealthLabel(status: TransferHealthStatus | 'loading') {
  if (status === 'binary_missing') return 'aria2c not found';
  if (status === 'locked') return 'In use by another process';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export type TransferHealth = {
  ready: boolean;
  status: TransferHealthStatus;
  engine?: 'native' | 'aria2';
  message: string;
  binaryPath: string;
  engineVersion: string;
};

export type TransferHostConfig = {
  version: number;
  aria2Path: string;
  builtInOnly?: boolean;
  downloadDirectory: string;
  maxActiveJobs: number;
  maxQueuedJobs: number;
  maxTrackedJobs: number;
  maxConnectionsPerHost: number;
  split: number;
  minSplitSizeBytes: number;
  maxDownloadBytesPerSecond: number;
  minimumFreeDiskBytes: number;
  continuePartialDownloads: boolean;
  alwaysResume: boolean;
  fileAllocation: string;
  autoRenameConflictingFiles: boolean;
  allowOverwriteExistingFiles: boolean;
  allowInsecureTls: boolean;
  userAgent: string;
};

export type TransferHostConfigPatch = Partial<
  Pick<
    TransferHostConfig,
    | 'aria2Path'
    | 'builtInOnly'
    | 'downloadDirectory'
    | 'maxActiveJobs'
    | 'maxConnectionsPerHost'
    | 'maxDownloadBytesPerSecond'
    | 'minimumFreeDiskBytes'
    | 'continuePartialDownloads'
    | 'alwaysResume'
    | 'fileAllocation'
    | 'autoRenameConflictingFiles'
    | 'allowOverwriteExistingFiles'
    | 'allowInsecureTls'
  >
>;

export type TransferHostConfigSaveResult = TransferHostConfig & {
  configRevision: string;
  warning: string;
};

export type TransferJob = {
  media?: { engine: string; format: string; files: number; notice: string };
  historical?: boolean;
  completedAt?: string;
  id: string;
  name: string;
  status: TransferJobStatus;
  directory: string;
  outputPath: string;
  source: string;
  totalBytes: number;
  completedBytes: number;
  progressPercent: number;
  bytesPerSecond: number;
  connections: number;
  etaSeconds: number;
  errorCode: string;
  errorMessage: string;
  expectedSha256: string;
  actualSha256: string;
  verifiedBytes: number;
  verificationStatus:
    | 'not_requested'
    | 'pending'
    | 'verifying'
    | 'verified'
    | 'failed'
    | 'mismatch'
    | 'unavailable';
  verificationMessage: string;
  retryAvailable: boolean;
  retryUnavailableReason: string;
};

export type TransferMetrics = {
  inFlightBytes: number;
  inFlightTotal: number;
  etaSeconds: number;
  activeCount: number;
  queuedCount: number;
  pausedCount: number;
  completedCount: number;
  failedCount: number;
  cancelledCount: number;
  totalCount: number;
  bytesPerSecond: number;
};

export type TransferSnapshot = {
  historyRevision?: string;
  aria2Included?: boolean;
  hasSavedQueue?: boolean;
  persistenceWarning?: string;
  observedAt: string;
  health: TransferHealth;
  config: TransferHostConfig;
  configRevision: string;
  metrics: TransferMetrics;
  jobs: TransferJob[];
  preservedPartials: { path: string; sizeBytes: number; jobId: string }[];
};

export type TransferMutationResult = {
  id: string;
  persistenceWarning: string;
};

export type TransferRequestHeader = {
  name: string;
  value: string;
};

export type TransferBatchJob = {
  source: string;
  outputName?: string;
  sha256?: string;
  destinationDirectory?: string;
  headers?: TransferRequestHeader[];
  userAgent?: string;
};

export type TransferBatchFailureCode =
  | 'invalid_request'
  | 'managed_header'
  | 'engine_stopped'
  | 'queue_full'
  | 'insufficient_disk'
  | 'cancelled'
  | 'engine_rejected';

export type TransferBatchItemResult = {
  index: number;
  queued: boolean;
  id: string;
  failureCode: TransferBatchFailureCode | '';
  persistenceWarning: string;
};

export type TransferBatchResult = {
  requestedCount: number;
  queuedCount: number;
  failedCount: number;
  results: TransferBatchItemResult[];
  persistenceWarning: string;
};

export type GoBarrySettingChange = {
  key: string;
  before: string;
  after: string;
  note: string;
};

export type GoBarryMigrationPreview = {
  available: boolean;
  preferencesFound: boolean;
  sessionFound: boolean;
  sessionBytes: number;
  sessionEntries: number;
  settingChanges: GoBarrySettingChange[];
  preservedButUnsupported: string[];
  warnings: string[];
  targetConfigExists: boolean;
  targetSessionExists: boolean;
  alreadyImported: boolean;
  canImport: boolean;
  engineMustBeStopped: boolean;
  lastReceiptId: string;
  previewRevision: string;
};

export type GoBarryImportResult = {
  imported: boolean;
  preferencesImported: boolean;
  sessionImported: boolean;
  sessionEntriesAdded: number;
  sourcePreserved: boolean;
  alreadyImported: boolean;
  importedAt: string;
  message: string;
  receiptId: string;
};

export type GoBarryRollbackResult = {
  rolledBack: boolean;
  receiptId: string;
  sourcePreserved: boolean;
  rolledBackAt: string;
  message: string;
};

const healthStatuses = new Set<TransferHealthStatus>([
  'stopped',
  'starting',
  'running',
  'stopping',
  'binary_missing',
  'locked',
  'failed',
  'unavailable',
]);

const jobStatuses = new Set<TransferJobStatus>([
  'processing',
  'cancelling',
  'queued',
  'downloading',
  'paused',
  'completed',
  'failed',
  'cancelled',
  'unknown',
]);

const batchFailures: Record<TransferBatchFailureCode, string> = {
  invalid_request: 'invalid job options',
  managed_header: 'remove Range, If-Range and Accept-Encoding headers for the built-in engine',
  engine_stopped: 'engine stopped',
  queue_full: 'queue capacity reached',
  insufficient_disk: 'free-space reserve reached',
  cancelled: 'request cancelled',
  engine_rejected: 'The downloader rejected the job',
};

export function batchResultMessage({
  failedCount,
  queuedCount,
  requestedCount,
  results,
}: TransferBatchResult) {
  if (!failedCount) return '';
  const counts = new Map<TransferBatchFailureCode, number>();
  for (const item of results) {
    if (item.queued) continue;
    const code = item.failureCode || 'engine_rejected';
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const reasons = Array.from(counts, ([code, n]) => `${batchFailures[code]} (${n})`).join(', ');
  return queuedCount
    ? `Queued ${queuedCount} of ${requestedCount} independent downloads. ${failedCount} not queued: ${reasons}.`
    : `No downloads were queued. ${reasons || batchFailures.engine_rejected}`;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function boundedString(value: unknown, maximum = 8 * 1024) {
  return typeof value === 'string' ? value.slice(0, maximum) : '';
}

function boundedInteger(value: unknown, maximum = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && (value as number) >= 0
    ? Math.min(value as number, maximum)
    : 0;
}

function boundedNumber(value: unknown, maximum = Number.MAX_SAFE_INTEGER) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.min(value, maximum)
    : 0;
}

function boundedBoolean(value: unknown) {
  return value === true;
}

function normalizeHealth(input: unknown): TransferHealth {
  const value = record(input);
  const status = boundedString(value.status, 64) as TransferHealthStatus;
  return {
    ready: boundedBoolean(value.ready),
    status: healthStatuses.has(status) ? status : 'unavailable',
    engine: value.engine === 'native' || value.engine === 'aria2' ? value.engine : undefined,
    message: boundedString(value.message, 2 * 1024) || 'Downloader state is unavailable.',
    binaryPath: boundedString(value.binaryPath, 4 * 1024),
    engineVersion: boundedString(value.engineVersion, 128),
  };
}

function normalizeConfig(input: unknown): TransferHostConfig {
  const value = record(input);
  return {
    version: boundedInteger(value.version, 64),
    aria2Path: boundedString(value.aria2Path, 4 * 1024),
    builtInOnly: boundedBoolean(value.builtInOnly),
    downloadDirectory: boundedString(value.downloadDirectory, 4 * 1024),
    maxActiveJobs: boundedInteger(value.maxActiveJobs, 16),
    maxQueuedJobs: boundedInteger(value.maxQueuedJobs, 4096),
    maxTrackedJobs: boundedInteger(value.maxTrackedJobs, 4096),
    maxConnectionsPerHost: boundedInteger(value.maxConnectionsPerHost, 16),
    split: boundedInteger(value.split, 16),
    minSplitSizeBytes: boundedInteger(value.minSplitSizeBytes),
    maxDownloadBytesPerSecond: boundedInteger(value.maxDownloadBytesPerSecond),
    minimumFreeDiskBytes: boundedInteger(value.minimumFreeDiskBytes),
    continuePartialDownloads: boundedBoolean(value.continuePartialDownloads),
    alwaysResume: boundedBoolean(value.alwaysResume),
    fileAllocation: boundedString(value.fileAllocation, 32),
    autoRenameConflictingFiles: boundedBoolean(value.autoRenameConflictingFiles),
    allowOverwriteExistingFiles: boundedBoolean(value.allowOverwriteExistingFiles),
    allowInsecureTls: boundedBoolean(value.allowInsecureTls),
    userAgent: boundedString(value.userAgent, 256),
  };
}

export function normalizeTransferHostConfig(input: unknown) {
  return normalizeConfig(input);
}

function normalizeHostConfigSaveResult(input: unknown): TransferHostConfigSaveResult {
  const value = record(input);
  return {
    ...normalizeConfig(value),
    configRevision: boundedString(value.configRevision, 64),
    warning: boundedString(value.warning, 2 * 1024),
  };
}

function normalizeJob(input: unknown): TransferJob | null {
  const value = record(input);
  const id = boundedString(value.id, 256);
  if (!id) return null;
  const status = boundedString(value.status, 32) as TransferJobStatus;
  const verification = boundedString(value.verificationStatus, 32);
  const media = record(value.media);
  return {
    id,
    media: media.engine
      ? {
          engine: boundedString(media.engine, 32),
          format: boundedString(media.format, 32),
          files: boundedInteger(media.files),
          notice: boundedString(media.notice, 2048),
        }
      : undefined,
    historical: boundedBoolean(value.historical),
    completedAt: boundedString(value.completedAt, 128),
    name: boundedString(value.name, 2 * 1024) || 'Unnamed transfer',
    status: jobStatuses.has(status) ? status : 'unknown',
    directory: boundedString(value.directory, 4 * 1024),
    outputPath: boundedString(value.outputPath, 8 * 1024),
    source: boundedString(value.source, 8 * 1024),
    totalBytes: boundedInteger(value.totalBytes),
    completedBytes: boundedInteger(value.completedBytes),
    progressPercent: Math.min(100, boundedNumber(value.progressPercent, 100)),
    bytesPerSecond: boundedInteger(value.bytesPerSecond),
    connections: boundedInteger(value.connections, 64),
    etaSeconds: boundedInteger(value.etaSeconds, 365 * 24 * 60 * 60),
    errorCode: boundedString(value.errorCode, 128),
    errorMessage: boundedString(value.errorMessage, 2 * 1024),
    expectedSha256: boundedString(value.expectedSha256, 64),
    actualSha256: boundedString(value.actualSha256, 64),
    verifiedBytes: boundedInteger(value.verifiedBytes),
    verificationStatus:
      verification === 'pending' ||
      verification === 'verifying' ||
      verification === 'verified' ||
      verification === 'failed' ||
      verification === 'mismatch' ||
      verification === 'unavailable'
        ? verification
        : 'not_requested',
    verificationMessage: boundedString(value.verificationMessage, 2 * 1024),
    retryAvailable: boundedBoolean(value.retryAvailable),
    retryUnavailableReason: boundedString(value.retryUnavailableReason, 2 * 1024),
  };
}

function normalizeMetrics(input: unknown): TransferMetrics {
  const value = record(input);
  return {
    inFlightBytes: boundedInteger(value.inFlightBytes),
    inFlightTotal: boundedInteger(value.inFlightTotal),
    etaSeconds: boundedInteger(value.etaSeconds, 365 * 24 * 60 * 60),
    activeCount: boundedInteger(value.activeCount, 4096),
    queuedCount: boundedInteger(value.queuedCount, 4096),
    pausedCount: boundedInteger(value.pausedCount, 4096),
    completedCount: boundedInteger(value.completedCount, 4096),
    failedCount: boundedInteger(value.failedCount, 4096),
    cancelledCount: boundedInteger(value.cancelledCount, 4096),
    totalCount: boundedInteger(value.totalCount, 4096),
    bytesPerSecond: boundedInteger(value.bytesPerSecond),
  };
}

function normalizeMutationResult(input: unknown, requireID = true): TransferMutationResult {
  const value = record(input);
  const id = boundedString(value.id, 64);
  if ((requireID && !id) || (id && !/^[0-9a-fA-F]{1,64}$/.test(id))) {
    throw new Error('ProtoPeek did not return a valid transfer id.');
  }
  return {
    id,
    persistenceWarning: boundedString(value.persistenceWarning, 2 * 1024),
  };
}

export function normalizeTransferBatchResult(input: unknown): TransferBatchResult {
  const value = record(input);
  const rawResults = Array.isArray(value.results) ? value.results.slice(0, 32) : [];
  const results = rawResults.map((item, fallbackIndex) => {
    const candidate = record(item);
    const queued = boundedBoolean(candidate.queued);
    const id = boundedString(candidate.id, 64);
    if (queued && !/^[0-9a-fA-F]{1,64}$/.test(id)) {
      throw new Error('ProtoPeek returned an invalid batch transfer result.');
    }
    const rawFailureCode = boundedString(candidate.failureCode, 64) as TransferBatchFailureCode;
    return {
      index: Number.isSafeInteger(candidate.index)
        ? Math.min(Math.max(candidate.index as number, 0), 31)
        : fallbackIndex,
      queued,
      id: queued ? id : '',
      failureCode:
        !queued && Object.hasOwn(batchFailures, rawFailureCode) ? rawFailureCode : ('' as const),
      persistenceWarning: queued ? boundedString(candidate.persistenceWarning, 2 * 1024) : '',
    } satisfies TransferBatchItemResult;
  });
  const queuedCount = results.filter((result) => result.queued).length;
  const failedCount = results.length - queuedCount;
  return {
    requestedCount: Math.max(boundedInteger(value.requestedCount, 32), results.length),
    queuedCount,
    failedCount,
    results,
    persistenceWarning: boundedString(value.persistenceWarning, 2 * 1024),
  };
}

function boundedStringArray(input: unknown, maximumItems = 64, maximumLength = 2 * 1024) {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, maximumItems)
    .map((item) => boundedString(item, maximumLength))
    .filter(Boolean);
}

export function normalizeGoBarryMigrationPreview(input: unknown): GoBarryMigrationPreview {
  const value = record(input);
  const previewRevision = typeof value.previewRevision === 'string' ? value.previewRevision : '';
  if (!/^[0-9a-f]{64}$/.test(previewRevision)) {
    throw new Error('ProtoPeek did not return a valid GoBarryGo migration preview revision.');
  }
  const changes = Array.isArray(value.settingChanges)
    ? value.settingChanges.slice(0, 64).flatMap((item) => {
        const change = record(item);
        const key = boundedString(change.key, 128);
        if (!key) return [];
        return [
          {
            key,
            before: boundedString(change.before, 4 * 1024),
            after: boundedString(change.after, 4 * 1024),
            note: boundedString(change.note, 2 * 1024),
          },
        ];
      })
    : [];
  return {
    available: boundedBoolean(value.available),
    preferencesFound: boundedBoolean(value.preferencesFound),
    sessionFound: boundedBoolean(value.sessionFound),
    sessionBytes: boundedInteger(value.sessionBytes, 16 << 20),
    sessionEntries: boundedInteger(value.sessionEntries, 4096),
    settingChanges: changes,
    preservedButUnsupported: boundedStringArray(value.preservedButUnsupported),
    warnings: boundedStringArray(value.warnings),
    targetConfigExists: boundedBoolean(value.targetConfigExists),
    targetSessionExists: boundedBoolean(value.targetSessionExists),
    alreadyImported: boundedBoolean(value.alreadyImported),
    canImport: boundedBoolean(value.canImport),
    engineMustBeStopped: boundedBoolean(value.engineMustBeStopped),
    lastReceiptId: boundedString(value.lastReceiptId, 96),
    previewRevision,
  };
}

export function normalizeGoBarryImportResult(input: unknown): GoBarryImportResult {
  const value = record(input);
  const rawImportedAt = boundedString(value.importedAt, 128);
  return {
    imported: boundedBoolean(value.imported),
    preferencesImported: boundedBoolean(value.preferencesImported),
    sessionImported: boundedBoolean(value.sessionImported),
    sessionEntriesAdded: boundedInteger(value.sessionEntriesAdded, 4096),
    sourcePreserved: boundedBoolean(value.sourcePreserved),
    alreadyImported: boundedBoolean(value.alreadyImported),
    importedAt: rawImportedAt && Number.isFinite(Date.parse(rawImportedAt)) ? rawImportedAt : '',
    message: boundedString(value.message, 2 * 1024),
    receiptId: boundedString(value.receiptId, 96),
  };
}

export function normalizeGoBarryRollbackResult(input: unknown): GoBarryRollbackResult {
  const value = record(input);
  const rawRolledBackAt = boundedString(value.rolledBackAt, 128);
  return {
    rolledBack: boundedBoolean(value.rolledBack),
    receiptId: boundedString(value.receiptId, 96),
    sourcePreserved: boundedBoolean(value.sourcePreserved),
    rolledBackAt:
      rawRolledBackAt && Number.isFinite(Date.parse(rawRolledBackAt)) ? rawRolledBackAt : '',
    message: boundedString(value.message, 2 * 1024),
  };
}

export function normalizeTransferSnapshot(input: unknown): TransferSnapshot {
  const value = record(input);
  const rawJobs = Array.isArray(value.jobs) ? value.jobs.slice(0, 4096 + 128) : [];
  const jobs = rawJobs.map(normalizeJob).filter((job): job is TransferJob => job !== null);
  const rawObservedAt = boundedString(value.observedAt, 128);
  const preservedPartials = Array.isArray(value.preservedPartials)
    ? value.preservedPartials.slice(0, 64).flatMap((item) => {
        const entry = record(item);
        if (
          typeof entry.path !== 'string' ||
          !entry.path ||
          entry.path.length > 4 * 1024 + 128 ||
          [...entry.path].some(
            (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127
          ) ||
          typeof entry.jobId !== 'string' ||
          !/^[0-9a-fA-F]{1,64}$/.test(entry.jobId) ||
          !Number.isSafeInteger(entry.sizeBytes) ||
          (entry.sizeBytes as number) < 0
        )
          return [];
        return [{ path: entry.path, sizeBytes: entry.sizeBytes as number, jobId: entry.jobId }];
      })
    : [];
  return {
    aria2Included: boundedBoolean(value.aria2Included),
    hasSavedQueue:
      value.hasSavedQueue === undefined ? undefined : boundedBoolean(value.hasSavedQueue),
    persistenceWarning: boundedString(value.persistenceWarning, 2048),
    observedAt:
      rawObservedAt && Number.isFinite(Date.parse(rawObservedAt))
        ? rawObservedAt
        : new Date(0).toISOString(),
    health: normalizeHealth(value.health),
    config: normalizeConfig(value.config),
    configRevision: boundedString(value.configRevision, 64),
    metrics: normalizeMetrics(value.metrics),
    jobs,
    preservedPartials,
  };
}

export async function fetchTransferSnapshot(
  signal?: AbortSignal,
  previous?: TransferSnapshot | null
): Promise<TransferSnapshot> {
  const raw = record(
    await requestJSON('api/transfers/snapshot', {
      method: 'GET',
      signal,
      headers:
        previous === undefined
          ? undefined
          : { 'X-ProtoPeek-History': previous?.historyRevision || 'new' },
    })
  );
  const next = normalizeTransferSnapshot(raw);
  if (
    typeof raw.historyRevision === 'string' &&
    /^[a-f0-9]{1,16}$/.test(raw.historyRevision) &&
    Array.isArray(raw.jobs) &&
    raw.jobs.length === next.jobs.length
  ) {
    next.historyRevision = raw.historyRevision;
  }
  if (raw.reuseHistory !== undefined) {
    const count = boundedInteger(raw.reuseHistory);
    if (
      !count ||
      !previous?.historyRevision ||
      previous.historyRevision !== next.historyRevision ||
      count > previous.jobs.length ||
      next.jobs.length + count > 4096 + 128
    ) {
      if (previous) return fetchTransferSnapshot(signal);
      throw new Error('Download history unavailable. Refresh the queue.');
    }
    next.jobs.push(...previous.jobs.slice(-count));
  }
  return next;
}

export async function saveTransferHostConfig(
  expectedRevision: string,
  patch: TransferHostConfigPatch,
  signal?: AbortSignal
) {
  return normalizeHostConfigSaveResult(
    await mutateTransfer('api/transfers/config', { expectedRevision, ...patch }, signal)
  );
}

function mutateTransfer(path: string, body?: unknown, signal?: AbortSignal) {
  return requestJSON(path, {
    method: 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
}

export async function addMedia(
  url: string,
  engine: string,
  mode: string,
  directory: string,
  fields: FormData
) {
  const format =
    mode === 'media'
      ? 'auto'
      : mode === 'archive'
        ? 'page'
        : mode === 'gallery'
          ? 'images'
          : mode.replace('-links', '');
  return normalizeMutationResult(
    await mutateTransfer('api/media/add', {
      url,
      engine,
      format,
      directory,
      start: Number(fields.get('start') || 1),
      end: Number(fields.get('end') || 1),
    })
  );
}

export async function startTransferEngine(signal?: AbortSignal) {
  await mutateTransfer('api/transfers/start', undefined, signal);
}

export async function stopTransferEngine(signal?: AbortSignal) {
  await mutateTransfer('api/transfers/stop', undefined, signal);
}

export async function forgetPreservedPartial(path: string, signal?: AbortSignal) {
  await mutateTransfer('api/transfers/preserved/forget', { path }, signal);
}

export async function addTransfer(
  source: string,
  options: { outputName?: string; sha256?: string } = {},
  signal?: AbortSignal
) {
  const payload: Record<string, unknown> = { sources: [source] };
  if (options.outputName) payload.outputName = options.outputName;
  if (options.sha256) payload.sha256 = options.sha256;
  return normalizeMutationResult(await mutateTransfer('api/transfers/add', payload, signal));
}

export async function addTransferBatch(jobs: TransferBatchJob[], signal?: AbortSignal) {
  if (jobs.length === 0 || jobs.length > 32) {
    throw new Error('A batch must contain between 1 and 32 independent downloads.');
  }
  const payload = {
    jobs: jobs.map((job) => ({
      sources: [job.source],
      ...(job.outputName ? { outputName: job.outputName } : {}),
      ...(job.sha256 ? { sha256: job.sha256 } : {}),
      ...(job.destinationDirectory ? { destinationDirectory: job.destinationDirectory } : {}),
      ...(job.headers?.length ? { headers: job.headers.slice(0, 16) } : {}),
      ...(job.userAgent ? { userAgent: job.userAgent } : {}),
    })),
  };
  return normalizeTransferBatchResult(await mutateTransfer('api/transfers/batch', payload, signal));
}

export async function mutateTransferJob(
  action: 'pause' | 'resume' | 'retry' | 'cancel' | 'forget',
  id: string,
  signal?: AbortSignal,
  media = false
) {
  if (media) {
    await mutateTransfer('api/media/action?view=receipt', { id, action }, signal);
    return { id: action === 'retry' ? id : '', persistenceWarning: '' };
  }
  const input = await mutateTransfer(`api/transfers/${action}`, { id }, signal);
  return normalizeMutationResult(input, action === 'retry');
}

export async function mutateTransferQueue(
  action: 'pause-all' | 'resume-all',
  signal?: AbortSignal
) {
  return normalizeMutationResult(
    await mutateTransfer(`api/transfers/${action}`, undefined, signal),
    false
  );
}

export async function previewGoBarryMigration(signal?: AbortSignal) {
  return normalizeGoBarryMigrationPreview(
    await mutateTransfer('api/transfers/migrations/gobarry/preview', undefined, signal)
  );
}

export async function importGoBarryState(
  options: { importPreferences: boolean; importSession: boolean; expectedRevision: string },
  signal?: AbortSignal
) {
  return normalizeGoBarryImportResult(
    await mutateTransfer(
      'api/transfers/migrations/gobarry/import',
      {
        ...options,
        acknowledgeSourcePreserved: true,
      },
      signal
    )
  );
}

export async function rollbackGoBarryState(receiptId: string, signal?: AbortSignal) {
  return normalizeGoBarryRollbackResult(
    await mutateTransfer(
      'api/transfers/migrations/gobarry/rollback',
      { receiptId, acknowledgeCurrentStateCheck: true },
      signal
    )
  );
}
