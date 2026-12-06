import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const REPORTS_DIR = path.join(ROOT_DIR, 'reports');
const SKILL_PATH = path.join(
  ROOT_DIR,
  'skills',
  'ecommerce-supplychain-audit',
  'SKILL.md'
);
const FORMULAS_PATH = path.join(
  ROOT_DIR,
  'skills',
  'ecommerce-supplychain-audit',
  'references',
  'category_formulas.md'
);

/**
 * 读取本地 server/.env.local（不入 Git）
 */
function loadLocalEnv() {
  const envPath = path.join(__dirname, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf-8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT || 8787);
const DEEPSEEK_API_KEY = (process.env.DEEPSEEK_API_KEY || '').trim();
const DEEPSEEK_MODEL = (process.env.DEEPSEEK_MODEL || 'deepseek-chat').trim();
const BOCHA_API_KEY = (process.env.BOCHA_API_KEY || '').trim();
const TAVILY_API_KEY = (process.env.TAVILY_API_KEY || '').trim();

const CATEGORY_LABELS = {
  down_jacket: '羽绒服',
  home_textile: '家纺床品',
  outdoor_apparel: '冲锋衣/鞋服',
  electronics_3c: '3C配件',
};

function getSearchProvider() {
  if (BOCHA_API_KEY) return 'bocha';
  if (TAVILY_API_KEY) return 'tavily';
  return 'none';
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(body);
}

function sendSse(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function readRequestBody(req, limitBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

async function searchWithBocha(query, signal) {
  const resp = await fetch('https://api.bochaai.com/v1/web-search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${BOCHA_API_KEY}`,
    },
    body: JSON.stringify({
      query,
      freshness: 'oneYear',
      summary: true,
      count: 5,
    }),
    signal,
  });
  if (!resp.ok) {
    throw new Error(`博查搜索 HTTP ${resp.status}`);
  }
  const json = await resp.json();
  const list = json?.data?.webPages?.value || [];
  return list.slice(0, 5).map((item) => ({
    title: item.name || '',
    url: item.url || '',
    snippet: item.summary || item.snippet || '',
    date: item.dateLastCrawled || '',
  }));
}

async function searchWithTavily(query, signal) {
  const resp = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: TAVILY_API_KEY,
      query,
      search_depth: 'basic',
      max_results: 5,
    }),
    signal,
  });
  if (!resp.ok) {
    throw new Error(`Tavily 搜索 HTTP ${resp.status}`);
  }
  const json = await resp.json();
  const list = json?.results || [];
  return list.slice(0, 5).map((item) => ({
    title: item.title || '',
    url: item.url || '',
    snippet: item.content || '',
    date: item.published_date || '',
  }));
}

async function runWebSearchBundle(payload, parentSignal) {
  const provider = getSearchProvider();
  if (provider === 'none') {
    return { provider: 'none', sections: [], warnings: [] };
  }

  const categoryName = CATEGORY_LABELS[payload.category] || payload.category;
  const queries = [];

  if (payload.companyName && !payload.companyName.includes('示例')) {
    queries.push({
      label: '工商与经营风险',
      query: `${payload.companyName} 工商 成立时间 注册资本 经营范围 行政处罚`,
    });
  } else if (payload.brandAndModel) {
    queries.push({
      label: '品牌与代工线索',
      query: `${payload.brandAndModel} ${payload.shipFrom || ''} 品牌 厂家 贴牌`,
    });
  }

  queries.push({
    label: '原料大宗行情',
    query: `${categoryName} ${payload.coreSpecText || ''} 原料行情 价格 2025 2026`,
  });

  queries.push({
    label: '市场监管抽检与暗雷',
    query: `${payload.brandAndModel || ''} ${categoryName} 市场监管 抽检 不合格 虚标`,
  });

  const searchFn = provider === 'bocha' ? searchWithBocha : searchWithTavily;
  const warnings = [];

  const results = await Promise.all(
    queries.map(async (q) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const onParentAbort = () => controller.abort();
      parentSignal?.addEventListener('abort', onParentAbort, { once: true });
      try {
        const items = await searchFn(q.query, controller.signal);
        return { label: q.label, query: q.query, items, error: '' };
      } catch (err) {
        const msg = err.message || String(err);
        warnings.push(`${q.label}检索失败：${msg}`);
        return { label: q.label, query: q.query, items: [], error: msg };
      } finally {
        clearTimeout(timeout);
        parentSignal?.removeEventListener('abort', onParentAbort);
      }
    })
  );

  return { provider, sections: results, warnings };
}

function buildSystemPrompt(skillText, formulasText, searchProvider) {
  return `你是「电商单品供应链与成本穿透审计专家」。请严格遵守以下项目规范（SKILL.md）与品类公式唯一事实来源（category_formulas.md），输出一份严谨、防幻觉的标准 JSON 审计报告。

=== 项目规范 SKILL.md ===
${skillText}

=== 品类公式库 references/category_formulas.md（唯一事实来源） ===
${formulasText}

=== 强制输出规则 ===
1. 必须仅输出一个合法的 JSON 对象（不要输出 Markdown 解释文字，不要输出 \`\`\`json 包裹以外的多余文本）。
2. JSON 必须严格匹配以下结构（字段名不可更改）：
{
  "meta": {
    "reportId": "string (如 DS-款号-YYYYMMDD)",
    "auditedAt": "YYYY-MM-DD",
    "brandAndModel": "string",
    "category": "down_jacket | home_textile | outdoor_apparel | electronics_3c",
    "shipFrom": "string",
    "actualPaidPrice": 0,
    "coreSpecLabel": "string",
    "companyName": "string"
  },
  "verdict": {
    "light": "red | yellow | green",
    "headline": "string (一句话红绿灯总评标题，带具体价格与成本对比)",
    "summary": "string (120~240字核心结论摘要，明确列出原料成本、裸成本底线、履约扣点与实付价差额)",
    "confidence": "high | medium | low",
    "dataGaps": ["string (未能核实的信息缺口列表)"]
  },
  "companyProfile": {
    "legalEntity": "string",
    "registrationStatus": "string (若无实时搜索依据，必须写 '未核实（当前未接入实时工商检索源）'，严禁编造)",
    "establishedDate": "string (若未核实写 '未核实')",
    "registeredCapital": "string (若未核实写 '未核实')",
    "businessScope": "string (若未核实写 '未核实')",
    "shellAndVestRisk": "string (结合发货地产业带、品牌名与企业命名特征给出客观贴牌/马甲风险评估)",
    "sourceNote": "string (明确注明模型名称、核查日期及是否接入实时搜索引擎)"
  },
  "costBreakdown": {
    "industryBelt": "string",
    "rawMaterialUnitPrice": "string",
    "nakedCostMin": 0,
    "nakedCostMax": 0,
    "fulfillmentAndPlatformCost": 0,
    "items": [
      { "name": "string", "min": 0, "max": 0, "basis": "string" }
    ],
    "priceComparisonNote": "string"
  },
  "regulatoryHazards": [
    {
      "severity": "high | medium | low",
      "title": "string",
      "detail": "string",
      "evidence": "string"
    }
  ],
  "physicalChecklist": [
    {
      "step": "string",
      "method": "string",
      "passCriteria": "string",
      "failSignal": "string"
    }
  ]
}
3. 防幻觉红线：当前实时搜索源状态为「${searchProvider === 'none' ? '未接入外部实时搜索引擎（仅规则与知识库穿透）' : `已接入 ${searchProvider} 实时搜索`}」。若未检索到具体工商注册日期、注册资本或针对该企业的抽检通报，严禁编造具体数字或虚假通报，必须如实填写“未核实（原因）”并写入 verdict.dataGaps。
4. 成本测算必须与前端输入的克重/数量、原料单价以及 category_formulas.md 中的固定工艺/履约基准严格一致，数值逻辑自洽。
5. regulatoryHazards 至少提供 2~3 条高针对性风险点；physicalChecklist 至少提供 3 条消费者到手可立即操作的物理自测步骤。`;
}

function buildUserPrompt(payload, searchBundle) {
  const today = new Date().toISOString().slice(0, 10);
  const categoryName = CATEGORY_LABELS[payload.category] || payload.category;

  let searchContext = '（本次未配置外部实时搜索 API Key，无实时网页检索结果。请严格执行防幻觉规则，工商实时状态与最新通报均标注未核实，重点完成产业带成本穿透、马甲结构风险分析、品类高频抽检暗雷与物理自测清单。）';

  if (searchBundle.provider !== 'none') {
    const blocks = searchBundle.sections.map((sec) => {
      if (sec.error) {
        return `### ${sec.label}（检索词：${sec.query}）\n- 联网检索失败（${sec.error}），不得假设未查到等于无记录，须标注未核实`;
      }
      if (!sec.items.length) {
        return `### ${sec.label}（检索词：${sec.query}）\n- 未检索到相关公开条目`;
      }
      const lines = sec.items.map(
        (it, idx) =>
          `${idx + 1}. [${it.title}](${it.url})${it.date ? ` (${it.date})` : ''}\n   摘要：${it.snippet}`
      );
      return `### ${sec.label}（检索词：${sec.query}）\n${lines.join('\n')}`;
    });
    searchContext = blocks.join('\n\n');
  }

  return `请对以下电商单品执行完整供应链与成本穿透审计（审计日期：${today}）：

## 单品喂料信息
- 品牌 / 款号：${payload.brandAndModel || '未提供'}
- 所属品类：${categoryName} (${payload.category})
- 发货地：${payload.shipFrom || '未提供'}
- 实付到手价：${payload.actualPaidPrice !== '' && payload.actualPaidPrice != null ? `¥${payload.actualPaidPrice}` : '未提供'}
- 核心参数描述：${payload.coreSpecText || '未提供'}
- 规格数量 / 克重：${payload.specQuantity ?? '未提供'}
- 原料行情单价：${payload.rawUnitPrice ?? '未提供'}
- 营业执照企业全称：${payload.companyName || '未提供'}

## 前端公式初算参考（请以此为基础核对并细化）
- 预估原料成本：¥${payload.costResult?.rawMaterialCost ?? '未知'}
- 出厂裸成本区间：¥${payload.costResult?.nakedCostMin ?? '未知'} ~ ¥${payload.costResult?.nakedCostMax ?? '未知'}
- 最低履约保本线：¥${payload.costResult?.totalFloorMin ?? '未知'}
- 产业带匹配提示：${payload.costResult?.beltMatchNote ?? '无'}

## 外部联网检索证据（搜索源：${searchBundle.provider}）
${searchContext}

请直接输出严格符合 Schema 的标准 JSON 对象。`;
}

function extractJsonObject(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function normalizeAuditReport(raw, payload, searchProvider) {
  const today = new Date().toISOString().slice(0, 10);
  const safeCategory = [
    'down_jacket',
    'home_textile',
    'outdoor_apparel',
    'electronics_3c',
  ].includes(raw?.meta?.category)
    ? raw.meta.category
    : payload.category || 'down_jacket';

  const safeLight = ['red', 'yellow', 'green'].includes(raw?.verdict?.light)
    ? raw.verdict.light
    : payload.costResult?.light || 'yellow';

  let safeConfidence = ['high', 'medium', 'low'].includes(
    raw?.verdict?.confidence
  )
    ? raw.verdict.confidence
    : 'medium';

  const dataGaps = Array.isArray(raw?.verdict?.dataGaps)
    ? raw.verdict.dataGaps.map((x) => String(x)).filter(Boolean)
    : [];

  if (searchProvider === 'none') {
    if (safeConfidence === 'high') safeConfidence = 'medium';
    const hasSearchGap = dataGaps.some(
      (g) => g.includes('搜索') || g.includes('联网') || g.includes('工商')
    );
    if (!hasSearchGap) {
      dataGaps.push(
        '当前未配置外部实时搜索 API Key（如博查/Tavily），企业工商实时存续状态与最新监管抽检通报待二次核实。'
      );
    }
  }

  return {
    meta: {
      reportId:
        raw?.meta?.reportId ||
        `DS-${Date.now().toString().slice(-6)}`,
      auditedAt: raw?.meta?.auditedAt || today,
      brandAndModel:
        raw?.meta?.brandAndModel || payload.brandAndModel || '未填写单品',
      category: safeCategory,
      shipFrom: raw?.meta?.shipFrom || payload.shipFrom || '未填写',
      actualPaidPrice:
        typeof raw?.meta?.actualPaidPrice === 'number'
          ? raw.meta.actualPaidPrice
          : Number(payload.actualPaidPrice) || 0,
      coreSpecLabel:
        raw?.meta?.coreSpecLabel || payload.coreSpecText || '未填写',
      companyName:
        raw?.meta?.companyName || payload.companyName || '未提供企业全称',
    },
    verdict: {
      light: safeLight,
      headline: raw?.verdict?.headline || '已完成 DeepSeek 供应链穿透评估',
      summary: raw?.verdict?.summary || '请查看下方成本明细与风险提示。',
      confidence: safeConfidence,
      dataGaps,
    },
    companyProfile: {
      legalEntity:
        raw?.companyProfile?.legalEntity ||
        payload.companyName ||
        '未提供企业全称',
      registrationStatus:
        raw?.companyProfile?.registrationStatus ||
        '未核实（待接入实时工商检索源）',
      establishedDate: raw?.companyProfile?.establishedDate || '未核实',
      registeredCapital: raw?.companyProfile?.registeredCapital || '未核实',
      businessScope: raw?.companyProfile?.businessScope || '未核实',
      shellAndVestRisk:
        raw?.companyProfile?.shellAndVestRisk ||
        '建议核对营业执照原图经营范围是否含生产/制造资质。',
      sourceNote:
        raw?.companyProfile?.sourceNote ||
        `DeepSeek (${DEEPSEEK_MODEL}) · ${today} · 搜索源：${searchProvider}`,
    },
    costBreakdown: {
      industryBelt:
        raw?.costBreakdown?.industryBelt ||
        payload.costResult?.beltMatchNote ||
        '待确认产业带',
      rawMaterialUnitPrice:
        raw?.costBreakdown?.rawMaterialUnitPrice ||
        `${payload.rawUnitPrice ?? '未提供'}`,
      nakedCostMin:
        typeof raw?.costBreakdown?.nakedCostMin === 'number'
          ? raw.costBreakdown.nakedCostMin
          : payload.costResult?.nakedCostMin || 0,
      nakedCostMax:
        typeof raw?.costBreakdown?.nakedCostMax === 'number'
          ? raw.costBreakdown.nakedCostMax
          : payload.costResult?.nakedCostMax || 0,
      fulfillmentAndPlatformCost:
        typeof raw?.costBreakdown?.fulfillmentAndPlatformCost === 'number'
          ? raw.costBreakdown.fulfillmentAndPlatformCost
          : 25,
      items: Array.isArray(raw?.costBreakdown?.items)
        ? raw.costBreakdown.items.map((it) => ({
            name: String(it?.name || '成本项'),
            min: Number(it?.min) || 0,
            max: Number(it?.max) || 0,
            basis: String(it?.basis || ''),
          }))
        : [],
      priceComparisonNote:
        raw?.costBreakdown?.priceComparisonNote ||
        payload.costResult?.verdictDetail ||
        '',
    },
    regulatoryHazards: Array.isArray(raw?.regulatoryHazards)
      ? raw.regulatoryHazards.map((hz) => ({
          severity: ['high', 'medium', 'low'].includes(hz?.severity)
            ? hz.severity
            : 'medium',
          title: String(hz?.title || '行业风险提示'),
          detail: String(hz?.detail || ''),
          evidence: String(hz?.evidence || '品类规则与行业抽检规律'),
        }))
      : [],
    physicalChecklist: Array.isArray(raw?.physicalChecklist)
      ? raw.physicalChecklist.map((chk) => ({
          step: String(chk?.step || '实物核验'),
          method: String(chk?.method || ''),
          passCriteria: String(chk?.passCriteria || ''),
          failSignal: String(chk?.failSignal || ''),
        }))
      : [],
  };
}

function saveReportToDisk(report) {
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '_',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');

  const baseName = String(report.meta.brandAndModel || 'audit')
    .replace(/[\\/:*?"<>|\s【】\[\]()（）]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36) || 'audit';

  const fileName = `${baseName}_${stamp}.json`;
  const fullPath = path.join(REPORTS_DIR, fileName);
  fs.writeFileSync(fullPath, JSON.stringify(report, null, 2), 'utf-8');
  return `reports/${fileName}`;
}

async function handleAuditStream(req, res) {
  const startedAt = Date.now();
  let payload;
  try {
    const rawBody = await readRequestBody(req);
    payload = JSON.parse(rawBody || '{}');
  } catch (err) {
    sendJson(res, 400, { error: `请求参数无效：${err.message}` });
    return;
  }

  if (!DEEPSEEK_API_KEY) {
    sendJson(res, 500, {
      error: '未配置 DEEPSEEK_API_KEY，请在 server/.env.local 中填写后重启后端。',
    });
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'Access-Control-Allow-Origin': '*',
  });

  const abortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    // Stage 1: 读取项目 SSOT 规范
    sendSse(res, 'stage', {
      step: 1,
      total: 4,
      percent: 15,
      message: '正在加载 SKILL.md 防幻觉铁律与 category_formulas.md 品类公式库…',
    });

    const skillText = fs.existsSync(SKILL_PATH)
      ? fs.readFileSync(SKILL_PATH, 'utf-8')
      : '';
    const formulasText = fs.existsSync(FORMULAS_PATH)
      ? fs.readFileSync(FORMULAS_PATH, 'utf-8')
      : '';

    // Stage 2: 外部实时搜索（已配 Key 时执行，未配时显式说明并优雅降级）
    const provider = getSearchProvider();
    sendSse(res, 'stage', {
      step: 2,
      total: 4,
      percent: 38,
      message:
        provider === 'none'
          ? '未配置外部搜索 Key，切换为 DeepSeek 深度规则穿透模式（未核实项自动标注缺口）…'
          : `正在通过 ${provider} 实时检索工商主体、原料行情与市场监管抽检暗雷…`,
    });

    const searchBundle = await runWebSearchBundle(
      payload,
      abortController.signal
    );

    // Stage 3: 调用 DeepSeek API
    sendSse(res, 'stage', {
      step: 3,
      total: 4,
      percent: 68,
      message: `正在调用 DeepSeek（${DEEPSEEK_MODEL}）执行 4 步供应链与成本底线穿透分析…`,
    });

    const systemPrompt = buildSystemPrompt(
      skillText,
      formulasText,
      searchBundle.provider
    );
    const userPrompt = buildUserPrompt(payload, searchBundle);

    const dsTimeout = setTimeout(() => abortController.abort(), 90000);
    let dsResp;
    try {
      dsResp = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify({
          model: DEEPSEEK_MODEL,
          temperature: 0.2,
          max_tokens: 4096,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: abortController.signal,
      });
    } finally {
      clearTimeout(dsTimeout);
    }

    if (!dsResp.ok) {
      const errBody = await dsResp.text().catch(() => '');
      let hint = `DeepSeek API 返回 HTTP ${dsResp.status}`;
      if (dsResp.status === 401) {
        hint = 'DeepSeek API Key 无效或已过期（HTTP 401），请核对 server/.env.local';
      } else if (dsResp.status === 402) {
        hint = 'DeepSeek 账户余额不足（HTTP 402），请先充值后再试';
      } else if (dsResp.status === 429) {
        hint = 'DeepSeek 请求触发限流（HTTP 429），请稍后重试';
      }
      throw new Error(`${hint}${errBody ? `：${errBody.slice(0, 200)}` : ''}`);
    }

    const dsData = await dsResp.json();
    const content = dsData?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('DeepSeek 返回内容为空，请重试');
    }

    // Stage 4: 校验 Schema 并归档到 reports/
    sendSse(res, 'stage', {
      step: 4,
      total: 4,
      percent: 92,
      message: '正在校验标准 AuditReport Schema 并自动归档至 reports/ 目录…',
    });

    const parsedRaw = extractJsonObject(content);
    const report = normalizeAuditReport(
      parsedRaw,
      payload,
      searchBundle.provider
    );
    const savedFile = saveReportToDisk(report);
    const elapsedMs = Date.now() - startedAt;

    sendSse(res, 'result', {
      percent: 100,
      report,
      savedFile,
      searchProvider: searchBundle.provider,
      searchWarnings: searchBundle.warnings,
      model: DEEPSEEK_MODEL,
      elapsedMs,
    });
    res.end();
  } catch (err) {
    if (err?.name === 'AbortError') {
      sendSse(res, 'error', { message: '审计请求已取消或超时（90秒）' });
    } else {
      sendSse(res, 'error', {
        message: err?.message || '实时审计执行失败',
      });
    }
    res.end();
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    res.end();
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      hasDeepSeekKey: Boolean(DEEPSEEK_API_KEY),
      model: DEEPSEEK_MODEL,
      searchProvider: getSearchProvider(),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/audit/stream') {
    await handleAuditStream(req, res);
    return;
  }

  sendJson(res, 404, { error: 'Not Found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(
    `[audit-server] 已启动：http://127.0.0.1:${PORT} | DeepSeek=${DEEPSEEK_MODEL} | Key=${DEEPSEEK_API_KEY ? '已加载' : '未配置'} | Search=${getSearchProvider()}`
  );
});
