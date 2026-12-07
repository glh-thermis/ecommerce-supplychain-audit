import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CACHE_DIR = path.join(__dirname, 'cache');
const CACHE_FILE = path.join(CACHE_DIR, 'company_cache.json');

const PLACEHOLDER_PATTERN = /示例|待核验|某某|未提供|测试公司|占位/;

export function getCompanyProviderStatus(env = process.env) {
  const endpoint = String(env.ALIYUN_COMPANY_ENDPOINT || '').trim();
  const appCode = String(env.ALIYUN_COMPANY_APPCODE || '').trim();
  const ttlHours = Number(env.COMPANY_CACHE_TTL_HOURS || 72) || 72;
  const configured = Boolean(endpoint && appCode);

  return {
    provider: configured ? 'aliyun_sd' : 'none',
    configured,
    endpoint,
    cacheTtlHours: ttlHours,
  };
}

function cleanCompanyKeyword(raw) {
  return String(raw || '')
    .trim()
    .replace(/[（(][^）)]*(示例|待核验|占位)[^）)]*[）)]/g, '')
    .trim();
}

function formatDateOnly(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  return s.split(' ')[0];
}

function readCacheStore() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return {};
    const raw = fs.readFileSync(CACHE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCacheEntry(cacheKey, entry) {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
  const store = readCacheStore();
  store[cacheKey] = entry;
  fs.writeFileSync(CACHE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

export function mapRawCompanyData(d) {
  if (!d || typeof d !== 'object') return null;
  const industryParts = [
    d.industryphy1Name,
    d.industryphy2Name,
    d.industryphy3Name,
    d.industryphy4Name,
  ].filter(Boolean);

  return {
    legalEntity: String(d.CompanyName || '').trim(),
    creditCode: String(d.CreditNo || d.CompanyCode || '').trim(),
    legalPerson: String(d.LegalPerson || '').trim(),
    registrationStatus: String(d.CompanyStatus || '').trim(),
    establishedDate: formatDateOnly(d.EstablishDate),
    registeredCapital: String(d.Capital || '').trim(),
    paidInCapital: String(d.PaidInCapital || d.RealCapital || '').trim() || '接口未单独披露实缴',
    companyType: String(d.CompanyType || '').trim(),
    industry: industryParts.join(' / '),
    address: String(d.CompanyAddress || '').trim(),
    businessScope: String(d.BusinessScope || '').trim(),
    regAuthority: String(d.Authority || '').trim(),
    approvedDate: formatDateOnly(d.IssueDate),
    insuredCount:
      typeof d.SsNum === 'number' && !Number.isNaN(d.SsNum) ? d.SsNum : null,
  };
}

export function extractRiskSignals(profile) {
  if (!profile) return [];
  const signals = [];

  if (profile.establishedDate) {
    const estMs = Date.parse(profile.establishedDate);
    if (!Number.isNaN(estMs)) {
      const ageDays = (Date.now() - estMs) / (1000 * 60 * 60 * 24);
      if (ageDays < 365) {
        signals.push(
          `成立不足 1 年的新设主体（成立日期 ${profile.establishedDate}），需警惕短期贴牌/店群马甲`
        );
      }
    }
  }

  if (
    profile.registrationStatus &&
    !/(存续|在业|在营|开业|正常)/.test(profile.registrationStatus)
  ) {
    signals.push(`企业登记状态异常：${profile.registrationStatus}`);
  }

  if (
    profile.businessScope &&
    !/(生产|制造|加工|缝制)/.test(profile.businessScope)
  ) {
    signals.push(
      '经营范围未见生产/制造/加工资质，大概率为商贸或电商贴牌分销主体'
    );
  }

  if (
    profile.address &&
    /(集群|托管|商务秘书|工位)/.test(profile.address)
  ) {
    signals.push('注册地址含集群/托管/商务秘书特征，轻资产空壳风险较高');
  }

  if (typeof profile.insuredCount === 'number' && profile.insuredCount === 0) {
    signals.push('参保人数为 0，属典型轻资产/贸易壳主体特征');
  }

  return signals;
}

export async function lookupCompanyProfile(rawCompanyName, options = {}) {
  const endpoint = String(options.endpoint || '').trim();
  const appCode = String(options.appCode || '').trim();
  const ttlHours = Number(options.ttlHours || 72) || 72;
  const ttlMs = ttlHours * 60 * 60 * 1000;

  if (!endpoint || !appCode) {
    return {
      status: 'unconfigured',
      fromCache: false,
      provider: 'none',
      message: '未配置工商 API AppCode',
      profile: null,
      riskSignals: [],
    };
  }

  const rawText = String(rawCompanyName || '').trim();
  const keyword = cleanCompanyKeyword(rawText);
  if (!rawText || PLACEHOLDER_PATTERN.test(rawText) || keyword.length < 4) {
    return {
      status: 'skipped',
      fromCache: false,
      provider: 'aliyun_sd',
      message: '企业名为空或含示例占位词，已跳过工商 API 扣费',
      profile: null,
      riskSignals: [],
    };
  }

  const store = readCacheStore();
  const cached = store[keyword];
  if (
    cached &&
    cached.profile &&
    typeof cached.cachedAt === 'number' &&
    Date.now() - cached.cachedAt < ttlMs
  ) {
    return {
      status: 'cached',
      fromCache: true,
      provider: 'aliyun_sd',
      message: `命中 ${ttlHours}h 本地工商缓存（本次 0 扣费）`,
      profile: cached.profile,
      riskSignals: Array.isArray(cached.riskSignals)
        ? cached.riskSignals
        : extractRiskSignals(cached.profile),
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const onParentAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `APPCODE ${appCode}`,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: new URLSearchParams({ keyword }).toString(),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        status: 'error',
        fromCache: false,
        provider: 'aliyun_sd',
        message: `工商 API HTTP ${resp.status}${errText ? `：${errText.slice(0, 120)}` : ''}`,
        profile: null,
        riskSignals: [],
      };
    }

    const json = await resp.json();
    const rawData = json?.data;
    const isOk =
      (json?.success === true || json?.code === 200) &&
      rawData &&
      typeof rawData === 'object' &&
      rawData.CompanyName;

    if (!isOk) {
      return {
        status: 'not_found',
        fromCache: false,
        provider: 'aliyun_sd',
        message: json?.msg ? `工商接口未命中：${json.msg}` : '工商接口未查到匹配企业',
        profile: null,
        riskSignals: [],
      };
    }

    const profile = mapRawCompanyData(rawData);
    const riskSignals = extractRiskSignals(profile);
    const entry = {
      cachedAt: Date.now(),
      keyword,
      profile,
      riskSignals,
    };

    writeCacheEntry(keyword, entry);
    if (profile.legalEntity && profile.legalEntity !== keyword) {
      writeCacheEntry(profile.legalEntity, entry);
    }

    return {
      status: 'verified',
      fromCache: false,
      provider: 'aliyun_sd',
      message: '工商 API 已直连核验并写入本地缓存',
      profile,
      riskSignals,
    };
  } catch (err) {
    return {
      status: 'error',
      fromCache: false,
      provider: 'aliyun_sd',
      message:
        err?.name === 'AbortError'
          ? '工商 API 请求超时（12秒）'
          : `工商 API 请求异常：${err?.message || String(err)}`,
      profile: null,
      riskSignals: [],
    };
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onParentAbort);
  }
}
