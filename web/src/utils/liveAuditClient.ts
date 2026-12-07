import type {
  AuditInputForm,
  AuditReport,
  CostCalculationResult,
} from '../types/audit';

export interface AuditStageEvent {
  step: number;
  total: number;
  percent: number;
  message: string;
}

export interface CompanyVerificationMeta {
  status: 'verified' | 'cached' | 'skipped' | 'not_found' | 'error' | 'unconfigured';
  fromCache: boolean;
  provider: string;
  message: string;
}

export interface LiveAuditResultMeta {
  savedFile: string;
  searchProvider: 'bocha' | 'tavily' | 'none';
  searchWarnings: string[];
  companyVerification?: CompanyVerificationMeta;
  model: string;
  elapsedMs: number;
}

export interface LiveAuditCallbacks {
  onStage: (stage: AuditStageEvent) => void;
  onResult: (report: AuditReport, meta: LiveAuditResultMeta) => void;
  onError: (message: string) => void;
}

export async function runLiveAuditStream(
  form: AuditInputForm,
  costResult: CostCalculationResult,
  callbacks: LiveAuditCallbacks,
  signal?: AbortSignal
): Promise<void> {
  let response: Response;
  try {
    response = await fetch('/api/audit/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, costResult }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      callbacks.onError('已取消本次实时审计');
      return;
    }
    callbacks.onError(
      '无法连接本地审计后端（http://127.0.0.1:8787）。请先在项目根目录运行 node server/index.mjs 启动后端服务。'
    );
    return;
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const errJson = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      callbacks.onError(errJson?.error || `后端返回 HTTP ${response.status}`);
    } else {
      callbacks.onError(
        `后端接口异常（HTTP ${response.status}）。请确认已运行 node server/index.mjs。`
      );
    }
    return;
  }

  if (!response.body) {
    callbacks.onError('浏览器不支持流式响应读取');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let receivedTerminalEvent = false;

  const dispatchFrame = (rawFrame: string) => {
    const lines = rawFrame.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventName === 'stage') {
      callbacks.onStage({
        step: Number(parsed.step) || 1,
        total: Number(parsed.total) || 5,
        percent: Number(parsed.percent) || 10,
        message: String(parsed.message || '正在处理…'),
      });
    } else if (eventName === 'result') {
      receivedTerminalEvent = true;
      const rawCv = parsed.companyVerification as
        | Partial<CompanyVerificationMeta>
        | undefined;
      callbacks.onResult(parsed.report as AuditReport, {
        savedFile: String(parsed.savedFile || ''),
        searchProvider:
          (parsed.searchProvider as LiveAuditResultMeta['searchProvider']) ||
          'none',
        searchWarnings: Array.isArray(parsed.searchWarnings)
          ? parsed.searchWarnings.map(String)
          : [],
        companyVerification: rawCv
          ? {
              status:
                (rawCv.status as CompanyVerificationMeta['status']) ||
                'unconfigured',
              fromCache: Boolean(rawCv.fromCache),
              provider: String(rawCv.provider || 'none'),
              message: String(rawCv.message || ''),
            }
          : undefined,
        model: String(parsed.model || 'deepseek-chat'),
        elapsedMs: Number(parsed.elapsedMs) || 0,
      });
    } else if (eventName === 'error') {
      receivedTerminalEvent = true;
      callbacks.onError(String(parsed.message || '实时审计执行失败'));
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';
      for (const frame of frames) {
        if (frame.trim()) {
          dispatchFrame(frame);
        }
      }
    }

    if (buffer.trim()) {
      dispatchFrame(buffer);
    }

    if (!receivedTerminalEvent) {
      callbacks.onError('连接意外中断，未收到完整审计结果');
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      callbacks.onError('已取消本次实时审计');
      return;
    }
    callbacks.onError(
      err instanceof Error ? err.message : '读取实时审计流失败'
    );
  } finally {
    reader.releaseLock();
  }
}
