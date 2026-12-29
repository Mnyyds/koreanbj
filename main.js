const siteBaseUrl = "https://ww1.koreanbj.club";
// Order matters: when the remembered base is blocked, fetchPage walks this
// list. kbjclub.club is the mirror proven to answer while the koreanbj.club
// family returns Cloudflare 403, so it comes second; the 403-prone family
// goes last. Every blocked attempt also feeds the host request limiter's
// per-host 403 streak (3 strikes locks the host for a minute), so reaching
// a working mirror with fewer dead attempts keeps later plays unpolluted.
const siteCandidates = [
  "https://ww1.koreanbj.club",
  "https://kbjclub.club",
  "https://koreanbj.live",
  "https://kbj1.com",
  "https://koreanbj.club",
  "https://www.koreanbj.club",
];
// Same UA string as the host browser-fingerprint transport (Chrome 150) and
// the device-verified KanAV module, so page fetches, credentials and the
// fingerprint transport all present one consistent browser identity.
const userAgent =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
const channel = "KoreanBJ";

const categoryList = [
  { id: "all", name: "最新", path: "/" },
  { id: "korean-bj", name: "Korean BJ", path: "/category/korean-bj/" },
  { id: "nsfw", name: "NSFW", path: "/category/nsfw/" },
  { id: "afreeca", name: "AfreecaTV", path: "/category/afreeca-tv/" },
  { id: "pandatv", name: "PandaTV", path: "/category/pandatv/" },
  { id: "popkontv", name: "PopkonTV", path: "/category/popkontv/" },
  { id: "soop", name: "SOOP", path: "/category/sooplive/" },
  { id: "dance", name: "Dance", path: "/tag/dance/" },
  { id: "cosplay", name: "Cosplay", path: "/category/cosplay/" },
  { id: "solo", name: "Solo", path: "/category/solo/" },
  { id: "couples", name: "Couples", path: "/category/couples/" },
  { id: "chinese", name: "Chinese", path: "/category/chinese/" },
  { id: "model", name: "Model", path: "/category/model/" },
  { id: "doggystyle", name: "Doggystyle", path: "/category/doggystyle/" },
  { id: "pussy", name: "Pussy", path: "/category/pussy/" },
  { id: "toys", name: "Toys", path: "/category/toys/" },
  { id: "licking", name: "Licking", path: "/category/licking/" },
  { id: "blowjob", name: "Blowjob", path: "/category/blowjob/" },
  { id: "anal", name: "Anal", path: "/tag/anal/" },
  { id: "lesbian", name: "Lesbian", path: "/tag/lesbian/" },
  { id: "teen", name: "Teen", path: "/category/teen/" },
  { id: "milf", name: "MILF", path: "/category/milf/" },
  { id: "big-tits", name: "Big Tits", path: "/tag/big-tits/" },
  { id: "amateur", name: "Amateur", path: "/tag/amateur/" },
  { id: "leaked", name: "Leaked", path: "/category/leaks/" },
  { id: "onlyfans", name: "OnlyFans", path: "/category/onlyfans/" },
  { id: "fantrie", name: "Fantrie", path: "/category/fantrie/" },
  { id: "shorts", name: "Shorts", path: "/category/shorts/" },
];

// ---------------------------------------------------------------- helpers

function truncate(text, limit) {
  const trimmed = String(text || "").trim();
  const characters = Array.from(trimmed);
  return characters.length <= limit ? trimmed : characters.slice(0, limit).join("") + "...";
}

function firstNonEmpty() {
  for (let i = 0; i < arguments.length; i++) {
    const value = arguments[i];
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }
  return "";
}

function decodeEntities(text) {
  return String(text || "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch (e) {
    return text;
  }
}

function pad2(value) {
  return value < 10 ? "0" + value : String(value);
}

function normalizeDate(text) {
  const matches = String(text || "").trim().match(/\d{4}-\d{1,2}-\d{1,2}/g) || [];
  for (const match of matches) {
    const parts = match.split("-").map((part) => parseInt(part, 10));
    const year = parts[0], month = parts[1], day = parts[2];
    if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return year + "-" + pad2(month) + "-" + pad2(day);
    }
  }
  const en = String(text || "").match(
    /(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})/i
  );
  if (en) {
    const months = {
      january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
      july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    };
    const month = months[en[1].toLowerCase()];
    const day = parseInt(en[2], 10);
    const year = parseInt(en[3], 10);
    if (month && day >= 1 && day <= 31 && year >= 2000) {
      return year + "-" + pad2(month) + "-" + pad2(day);
    }
  }
  return "";
}

function hostnameOf(url) {
  const m = String(url || "").match(/^https?:\/\/([^\/:?#]+)/i);
  return m ? m[1].toLowerCase() : "";
}

function originOf(url) {
  const m = String(url || "").match(/^(https?:\/\/[^\/:?#]+)/i);
  return m ? m[1] : "";
}

function queryParam(url, name) {
  const q = String(url || "").split("#")[0];
  const idx = q.indexOf("?");
  if (idx < 0) {
    return "";
  }
  const pairs = q.slice(idx + 1).split("&");
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    const key = eq < 0 ? pair : pair.slice(0, eq);
    if (safeDecode(key) === name) {
      return eq < 0 ? "" : safeDecode(pair.slice(eq + 1));
    }
  }
  return "";
}

function absoluteUrl(base, ref) {
  ref = decodeEntities(String(ref || "").trim());
  if (ref === "") {
    return "";
  }
  if (/^https?:\/\//i.test(ref)) {
    return ref.replace(/^http:/i, "https:");
  }
  if (ref.startsWith("//")) {
    return "https:" + ref;
  }
  const origin = originOf(base) || siteBaseUrl;
  if (ref.startsWith("/")) {
    return origin + ref;
  }
  try {
    return host.resolveUrl(base, ref).replace(/^http:/, "https:");
  } catch (e) {
    return origin + "/" + ref;
  }
}

function isHttpUrl(url) {
  return /^https?:\/\/[^\/\s]+/i.test(String(url || ""));
}

// Signed CDN links carry an "expires" unix time; treat them as stale 2 minutes before it.
function isExpiredUrl(url) {
  const exp = parseInt(queryParam(url, "expires"), 10);
  if (!exp) {
    return false;
  }
  return Date.now() / 1000 > exp - 120;
}

function cacheGet(key) {
  try {
    const v = host.cacheGet(key);
    return typeof v === "string" ? v : "";
  } catch (e) {
    return "";
  }
}

function cacheSet(key, value, ttlMs) {
  try {
    host.cacheSet(key, value, ttlMs);
  } catch (e) {}
}

// List cards carry no player/source marker (only post id, categories and a
// trailer), so a dead-source post cannot be spotted at list stage without
// fetching every detail page plus its embed (42 requests per 21-item page,
// which trips the host limiter). Instead, remember posts proven dead at
// play time and filter them out of later lists/searches at zero cost.
function deadKey(sourceId) {
  // List slugs may carry the "-koreanbj-club" suffix the detail slug lacks.
  return "dead:v1:" + String(sourceId || "").replace(/-koreanbj-club$/i, "");
}

function markSourceDead(sourceId) {
  if (sourceId) {
    cacheSet(deadKey(sourceId), "1", 30 * 24 * 60 * 60 * 1000);
  }
}

function filterKnownDead(items) {
  return items.filter((item) => !cacheGet(deadKey(item.sourceId)));
}

// ---------------------------------------------------------------- site access

let rememberedBase = "";

function getBase() {
  if (rememberedBase) {
    return rememberedBase;
  }
  let saved = "";
  try {
    saved = String(host.loadState("site") || "").trim();
  } catch (e) {}
  rememberedBase = siteCandidates.indexOf(saved) >= 0 ? saved : siteBaseUrl;
  return rememberedBase;
}

function rememberSite(base) {
  if (siteCandidates.indexOf(base) < 0 || base === rememberedBase) {
    rememberedBase = base === rememberedBase ? rememberedBase : base;
  }
  if (base !== getBase() || !rememberedBase) {
    rememberedBase = base;
  }
  try {
    if (String(host.loadState("site") || "") !== base) {
      host.saveState("site", base);
    }
  } catch (e) {}
  rememberedBase = base;
}

function isBlockedBody(body) {
  const head = String(body || "").slice(0, 4000);
  return /just a moment|your request was blocked|cf-browser-verification|attention required|you have been blocked|sorry, you have been blocked|cloudflare ray id/i.test(
    head
  );
}

function baseOfUrl(url) {
  const hostName = hostnameOf(url);
  for (const base of siteCandidates) {
    if (hostnameOf(base) === hostName) {
      return base;
    }
  }
  return "";
}

// One request to the remembered domain; other domains are only tried when it fails.
function fetchPage(path) {
  const current = getBase();
  const bases = [current].concat(siteCandidates.filter((b) => b !== current));
  let lastError = null;
  for (const base of bases) {
    const url = /^https?:\/\//i.test(path) ? path : base + path;
    try {
      const result = host.fetch({
        url,
        headers: {
          "User-Agent": userAgent,
          Referer: base + "/",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        },
        followRedirects: true,
        anyStatus: true,
        timeoutMs: 15000,
      });
      const body = String(result.body || "");
      if (result.status === 404 || result.status === 410) {
        return { body, url: result.url || url, status: result.status, notFound: true };
      }
      if (result.status < 200 || result.status >= 300) {
        lastError = new Error("HTTP " + result.status);
        continue;
      }
      if (isBlockedBody(body)) {
        lastError = new Error("Cloudflare 拦截，请切换网络或稍后重试");
        continue;
      }
      if (body.length < 300) {
        lastError = new Error("页面内容过短");
        continue;
      }
      const finalBase = baseOfUrl(result.url || url);
      if (finalBase) {
        rememberSite(finalBase);
      }
      return { body, url: result.url || url, status: result.status, notFound: false };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("无法访问 KoreanBJ");
}

// Fetch any allowed/dynamic host without following cross-site redirects automatically.
function fetchExternal(url, referer) {
  const response = host.fetch({
    url,
    headers: {
      "User-Agent": userAgent,
      Referer: referer || getBase() + "/",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
    noRedirect: true,
    anyStatus: true,
    timeoutMs: 15000,
  });
  const headers = response.headers || {};
  let location = "";
  for (const key in headers) {
    if (key.toLowerCase() === "location") {
      const v = headers[key];
      location = Array.isArray(v) ? String(v[0] || "") : String(v || "");
    }
  }
  return { status: response.status, body: String(response.body || ""), url: response.url || url, location };
}

function allowDynamicHost(url) {
  const h = hostnameOf(url);
  if (!h) {
    return false;
  }
  try {
    const active = host.dynamicHosts() || [];
    if (active.indexOf(h) >= 0) {
      return true;
    }
    const next = [h].concat(active.filter((x) => x !== h)).slice(0, 8);
    host.setDynamicHosts(next);
    return true;
  } catch (e) {
    return false;
  }
}

// ---------------------------------------------------------------- lists

function videoSlugFromHref(href) {
  const m = String(href || "").match(/\/video\/([^\/?#]+)/i);
  if (!m) {
    return "";
  }
  const slug = safeDecode(m[1]).trim();
  if (slug.length < 2 || /^(actor|author|page|tag|category|tags)$/i.test(slug)) {
    return "";
  }
  return slug;
}

function titleFromSlug(slug) {
  return safeDecode(slug).replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

function cleanCover(url, baseUrl) {
  let src = decodeEntities(String(url || "").trim());
  if (!src || src.startsWith("data:") || /placeholder|spinner|avatar|logo/i.test(src)) {
    return "";
  }
  src = absoluteUrl(baseUrl, src);
  return isHttpUrl(src) ? src : "";
}

function attrOf(tag, name) {
  const re = new RegExp("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i");
  const m = tag.match(re);
  if (!m) {
    return "";
  }
  return m[1] !== undefined ? m[1] : m[2];
}

function makeItem(slug, title, cover) {
  title = truncate(title || titleFromSlug(slug), 200);
  return {
    id: host.dramaId(slug),
    source: host.source,
    sourceId: slug,
    title,
    name: title,
    cover,
    totalEpisode: 1,
    badge: "KBJ",
    categoryName: "Korean BJ",
  };
}

// Each list card is one <article class="loop-video ..."> with its link, title and lazy cover.
function parseListItems(body, baseUrl) {
  const items = [];
  const seen = new Set();
  const articleRe = /<article\b[^>]*>([\s\S]*?)<\/article>/gi;
  let m;
  while ((m = articleRe.exec(body)) !== null) {
    const block = m[1];
    const aMatch = block.match(/<a\b[^>]*href\s*=\s*["']([^"']*\/video\/[^"']+)["'][^>]*>/i);
    if (!aMatch) {
      continue;
    }
    const slug = videoSlugFromHref(aMatch[1]);
    if (!slug) {
      continue;
    }
    const key = slug.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    let title = decodeEntities(attrOf(aMatch[0], "title")).trim();
    if (title.length < 2) {
      const header = block.match(/<header\b[^>]*>([\s\S]*?)<\/header>/i);
      if (header) {
        title = stripTags(header[1]);
      }
    }
    if (title.length < 2) {
      const alt = block.match(/<img\b[^>]*>/i);
      if (alt) {
        title = decodeEntities(attrOf(alt[0], "alt")).trim();
      }
    }
    let cover = "";
    const imgRe = /<img\b[^>]*>/gi;
    let im;
    while ((im = imgRe.exec(block)) !== null) {
      const tag = im[0];
      cover = cleanCover(
        firstNonEmpty(attrOf(tag, "data-src"), attrOf(tag, "data-lazy-src"), attrOf(tag, "data-original"), attrOf(tag, "src")),
        baseUrl
      );
      if (cover) {
        break;
      }
    }
    seen.add(key);
    items.push(makeItem(slug, title, cover));
  }
  if (items.length > 0) {
    return items;
  }
  // Fallback: scan video links anywhere in the page.
  const linkRe = /<a\b[^>]*href\s*=\s*["']([^"']*\/video\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((m = linkRe.exec(body)) !== null) {
    const slug = videoSlugFromHref(m[1]);
    if (!slug || seen.has(slug.toLowerCase())) {
      continue;
    }
    seen.add(slug.toLowerCase());
    let cover = "";
    const img = m[2].match(/<img\b[^>]*>/i);
    if (img) {
      cover = cleanCover(firstNonEmpty(attrOf(img[0], "data-src"), attrOf(img[0], "src")), baseUrl);
    }
    const title = firstNonEmpty(decodeEntities(attrOf(m[0].slice(0, m[0].indexOf(">") + 1), "title")), stripTags(m[2]));
    items.push(makeItem(slug, title, cover));
  }
  return items;
}

function hasMoreFromBody(body, page) {
  if (/<link[^>]+rel=["']next["']/i.test(body)) {
    return true;
  }
  // Search pages have no rel=next; they link the next page from the pagination block.
  const pag = body.match(/<div class=["']pagination["'][\s\S]*?<\/ul>/i);
  if (!pag) {
    return false;
  }
  const next = (parseInt(page, 10) || 1) + 1;
  const re = new RegExp("/page/" + next + "/", "i");
  return re.test(pag[0]);
}

function normalizeCategoryId(category) {
  category = String(category || "").trim();
  if (category === "" || category === "all" || category === "latest" || category === "全部" || category === "最新") {
    return "all";
  }
  return category;
}

// The site moved some categories: a few were renamed, others now live under /tag/.
const categoryAlias = {};
const categoryRouteMemo = {};

function pagedPath(path, page) {
  if (page <= 1) {
    return path;
  }
  if (path === "/") {
    return "/page/" + page + "/";
  }
  return path.replace(/\/?$/, "/") + "page/" + page + "/";
}

function categoryPath(category, page) {
  page = Math.max(1, parseInt(page, 10) || 1);
  category = normalizeCategoryId(category);
  if (!categoryRouteMemo[category]) {
    const saved = cacheGet("catroute:" + category);
    if (saved === "/tag/" + category + "/" || saved === "/category/" + category + "/") {
      categoryRouteMemo[category] = saved;
    }
  }
  if (categoryRouteMemo[category]) {
    return pagedPath(categoryRouteMemo[category], page);
  }
  if (categoryAlias[category]) {
    return pagedPath(categoryAlias[category], page);
  }
  const entry = categoryList.find((c) => c.id === category);
  let path = entry ? entry.path : null;
  if (!path) {
    path = /^[a-z0-9][a-z0-9-]{0,80}$/i.test(category) ? "/category/" + category + "/" : "/";
  }
  return pagedPath(path, page);
}

// Fetch a category page. Some sections live under /tag/ instead of /category/
// (or the other way round): when the first route is gone (404) or returns an
// empty archive, try the other route once and remember the one that has items.
function fetchCategoryPage(category, page) {
  category = normalizeCategoryId(category);
  const result = fetchPage(categoryPath(category, page));
  if (category === "all" || categoryRouteMemo[category] || !/^[a-z0-9][a-z0-9-]{0,80}$/i.test(category)) {
    return result;
  }
  const entry = categoryList.find((c) => c.id === category);
  const primaryPath = entry ? entry.path : "/category/" + category + "/";
  const empty = !result.notFound && parseListItems(result.body, result.url).length === 0;
  if (!result.notFound && !empty) {
    return result;
  }
  let altBase = "";
  if (primaryPath.indexOf("/category/") === 0) {
    altBase = "/tag/" + category + "/";
  } else if (primaryPath.indexOf("/tag/") === 0) {
    altBase = "/category/" + category + "/";
  }
  if (!altBase) {
    return result;
  }
  let alt;
  try {
    alt = fetchPage(pagedPath(altBase, page));
  } catch (e) {
    return result;
  }
  if (alt.notFound || parseListItems(alt.body, alt.url).length === 0) {
    return result;
  }
  categoryRouteMemo[category] = altBase;
  try {
    cacheSet("catroute:" + category, altBase, 24 * 60 * 60 * 1000);
  } catch (e) {}
  return alt;
}

// ---------------------------------------------------------------- detail / players

function playerSection(body) {
  const start = body.indexOf('<div class="video-player"');
  if (start < 0) {
    return body;
  }
  let end = body.indexOf('<div class="clear">', start);
  if (end < 0) {
    end = Math.min(body.length, start + 20000);
  }
  return body.slice(start, end);
}

// Some posts carry an empty VOE id (".../e//"); that embed can never play.
function isBrokenEmbed(url) {
  return /\/e\/*(?:[?#].*)?$/i.test(String(url || ""));
}

function isSiteHost(hostName) {
  if (!hostName) {
    return false;
  }
  return siteCandidates.some((base) => hostnameOf(base) === hostName) || hostName === "player.koreanbj.club";
}

// Returns the player sources found on a detail page, best first.
function findPlayers(body, pageUrl) {
  const section = playerSection(body);
  const found = [];
  const push = (kind, url) => {
    if (isBrokenEmbed(url)) {
      return;
    }
    if (url && !found.some((f) => f.url === url)) {
      found.push({ kind, url });
    }
  };
  const iframes = [];
  const iframeRe = /<iframe\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = iframeRe.exec(section)) !== null) {
    iframes.push(absoluteUrl(pageUrl, m[1]));
  }
  // 1. direct <video><source src="...mp4">
  const sourceRe = /<(?:source|video)\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi;
  while ((m = sourceRe.exec(section)) !== null) {
    const u = absoluteUrl(pageUrl, m[1]);
    if (/\.(?:mp4|m3u8)(?:[?#]|$)/i.test(u)) {
      push("direct", u);
    }
  }
  // 2. embeds that carry the file or token in their query
  const octs = iframes.filter((u) => /\/embed\/oct\d*-?play\.php/i.test(u) && queryParam(u, "token"));
  const siteHost = hostnameOf(pageUrl) || hostnameOf(getBase());
  octs.sort((a, b) => (hostnameOf(b) === siteHost ? 1 : 0) - (hostnameOf(a) === siteHost ? 1 : 0));
  for (const u of iframes) {
    if (/\/embed\/splay\.php/i.test(u)) {
      push("splay", u);
    } else if (/\/embed\/oct\d*-?play\.php/i.test(u) && queryParam(u, "token")) {
      push("oct", octs[0]);
    } else if (/\/embed\/kbj\.php/i.test(u) && /\.(?:mp4|m3u8)/i.test(queryParam(u, "url"))) {
      push("kbjphp", u);
    } else if (/\/embed\/[a-z0-9_-]+\.php(?:[?#]|$)/i.test(u) && isSiteHost(hostnameOf(u))) {
      // Site player pages (trial.php, tt_plyr.php, ...): the embed page itself
      // carries the playlist address, whatever name the site gives it next.
      push("siteembed", u);
    }
  }
  // 3. VOE style embeds (iframe injected by script on click)
  const jsRe = /setAttribute\(\s*["']src["']\s*,\s*["'](https?:\/\/[^"']+)["']/gi;
  while ((m = jsRe.exec(section)) !== null) {
    push("embed", decodeEntities(m[1]));
  }
  const cu = body.match(/"contentURL"\s*:\s*"(https?:\/\/[^"]+)"/i);
  if (cu) {
    push("embed", cu[1].replace(/\\\//g, "/"));
  }
  for (const u of iframes) {
    if (!found.some((f) => f.url === u)) {
      push("embed", u);
    }
  }
  return found;
}

// Media result in the exact shape of the device-verified KanAV module:
// {url, referer: <full player page>, credentials:{userAgent, referer, origin}}.
// Deliberately NOT used here:
// - host.finishMedia: the host fetches the playlist with only url+referer
//   (credentials are not injected), and 1.0.5 still failed on device with it.
//   KanAV returns the signed m3u8 + credentials and lets the player fetch it.
// - allowDynamicHost(media host): registering the media host (or listing it
//   in manifest hosts) pulls playlist/segment requests into the browser-
//   fingerprint transport, which rewrites UA/headers. KanAV segments play
//   over the plain connection with credentials headers; media hosts are
//   therefore kept out of manifest hosts and dynamic hosts alike. The
//   fingerprint stays for site/embed pages only.
function mediaResult(url, referer, playlist) {
  const finalUrl = url.replace(/^http:/i, "https:");
  const ref = referer || getBase() + "/";
  const result = {
    url: finalUrl,
    referer: ref,
    credentials: {
      userAgent,
      referer: ref,
      origin: originOf(ref),
    },
  };
  if (playlist) {
    result.playlist = playlist;
  }
  return result;
}

function resolveSplay(embedUrl, pageUrl) {
  const res = fetchExternal(embedUrl, pageUrl || getBase() + "/");
  const body = res.body;
  let m = body.match(/<video\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/i) || body.match(/<source\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  if (m) {
    const u = absoluteUrl(embedUrl, m[1]);
    if (/\.(?:mp4|m3u8)(?:[?#]|$)/i.test(u)) {
      return mediaResult(u, embedUrl);
    }
  }
  m = body.match(/https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/i);
  if (m) {
    return mediaResult(decodeEntities(m[0]), embedUrl);
  }
  return null;
}

// Fetch a site-hosted playlist and return its text when it really is one.
// Follows one redirect hop manually (fetchExternal does not follow), so a
// playlist endpoint that 302s to the real .m3u8 still validates.
function checkSitePlaylist(url, referer) {
  try {
    let pl = fetchExternal(url, referer);
    if (pl.status >= 300 && pl.status < 400 && pl.location) {
      pl = fetchExternal(absoluteUrl(url, pl.location), referer);
    }
    const text = String(pl.body || "").trim();
    if (pl.status === 200 && text.indexOf("#EXTM3U") === 0) {
      return text;
    }
  } catch (e) {}
  return "";
}

// Open a site player page (/embed/trial.php, /embed/tt_plyr.php, /embed/splay.php)
// and pull the playlist/file address out of it. The templates set it as
// var/let/const src = "/hdv2/<id>.m3u8" (or /ts/...), or a <video>/<source> tag.
function resolveSiteEmbed(embedUrl, pageUrl) {
  const res = fetchExternal(embedUrl, pageUrl || getBase() + "/");
  if (res.status !== 200) {
    return null;
  }
  const body = res.body;
  const referer = embedUrl;
  // tt_plyr now points src at a playlist endpoint without an .m3u8 suffix
  // (/embed/recordplay.php?id=...&q=3); accept any src the player loads.
  let m = body.match(/(?:var|let|const)\s+src\s*=\s*["']([^"']+)["']/i);
  if (m && !/^(?:data:|javascript:)/i.test(m[1])) {
    const srcUrl = absoluteUrl(embedUrl, m[1]);
    if (/\.mp4(?:[?#]|$)/i.test(srcUrl)) {
      return mediaResult(srcUrl, referer);
    }
    // Playlist (trial /hdv2/*.m3u8, tt_plyr /ts/*.m3u8 or recordplay.php):
    // validate it here instead of handing the player a dead endpoint.
    // tt_plyr sources are partly gone upstream (recordplay answers 500
    // "No sources found", /ts/ answers 403 on every mirror).
    // On failure return null and let other players / a clean error take
    // over. Do NOT attach mirror variants: 1.0.7 returned the dead
    // endpoint plus five mirror routes, player recovery then hammered
    // every site mirror with 403 playlist requests, and afterwards even
    // previously playable videos failed on device (host per-host 403
    // streak/backoff plus site-side rate limiting). A bad video must
    // fail in isolation without touching global state or other plays.
    // Validation runs on the device egress, so a playlist that fails
    // here would fail in the player on the same egress anyway.
    const checked = checkSitePlaylist(srcUrl, embedUrl);
    if (checked) {
      return mediaResult(srcUrl, referer, checked);
    }
    return null;
  }
  m = body.match(/<(?:video|source)\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  if (m) {
    const u = absoluteUrl(embedUrl, m[1]);
    if (/\.(?:mp4|m3u8)(?:[?#]|$)/i.test(u)) {
      return mediaResult(u, referer);
    }
  }
  m = body.match(/["'](\/[^"']+\.(?:m3u8|mp4)(?:\?[^"']*)?)["']/i);
  if (m) {
    return mediaResult(absoluteUrl(embedUrl, m[1]), referer);
  }
  m = body.match(/https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/i);
  if (m) {
    return mediaResult(decodeEntities(m[0]), referer);
  }
  return null;
}

function resolveOct(embedUrl) {
  const token = queryParam(embedUrl, "token");
  const origin = originOf(embedUrl);
  if (!token || !origin) {
    return null;
  }
  return mediaResult(origin + "/embed/ppcheck-prox.php?pp=" + encodeURIComponent(token), embedUrl);
}

function resolveKbjPhp(embedUrl) {
  const file = queryParam(embedUrl, "url");
  if (!/^https?:\/\//i.test(file)) {
    return null;
  }
  return mediaResult(file, embedUrl);
}

// ---- VOE decoding (rot13 -> strip markers -> base64 -> shift -3 -> reverse -> base64 -> JSON)
function rot13(text) {
  return text.replace(/[a-zA-Z]/g, (c) => {
    const base = c <= "Z" ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

function b64ToLatin1(text) {
  let t = String(text || "").replace(/[^A-Za-z0-9+\/=]/g, "");
  while (t.length % 4 !== 0) {
    t += "=";
  }
  const bytes = host.base64Decode(t);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function b64ToUtf8(text) {
  let t = String(text || "").replace(/[^A-Za-z0-9+\/=]/g, "");
  while (t.length % 4 !== 0) {
    t += "=";
  }
  return host.utf8Decode(host.base64Decode(t));
}

function decodeVoe(body) {
  const blocks = [];
  const re = /<script[^>]*type\s*=\s*["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(body)) !== null) {
    blocks.push(m[1].trim());
  }
  for (const block of blocks) {
    try {
      const parsed = JSON.parse(block);
      const enc = Array.isArray(parsed) ? String(parsed[0] || "") : "";
      if (!enc) {
        continue;
      }
      let t = rot13(enc);
      for (const p of ["@$", "^^", "~@", "%?", "*~", "!!", "#&"]) {
        t = t.split(p).join("_");
      }
      t = t.split("_").join("");
      const step1 = b64ToLatin1(t);
      let step2 = "";
      for (let i = 0; i < step1.length; i++) {
        step2 += String.fromCharCode(step1.charCodeAt(i) - 3);
      }
      const step3 = step2.split("").reverse().join("");
      const data = JSON.parse(b64ToUtf8(step3));
      if (data && (data.source || data.direct_access_url)) {
        return data;
      }
    } catch (e) {}
  }
  // Older VOE pages: plain sources
  const hls = body.match(/["']hls["']\s*:\s*["']([^"']+)["']/i);
  if (hls) {
    let u = hls[1];
    if (!/^https?:/i.test(u)) {
      try {
        u = host.utf8Decode(host.base64Decode(u));
      } catch (e) {}
    }
    if (/^https?:/i.test(u)) {
      return { source: u };
    }
  }
  const mp4 = body.match(/https?:\/\/[^\s"'<>\\]+\.mp4(?:\?[^\s"'<>\\]*)?/i);
  if (mp4 && !/bigbuckbunny|test-videos/i.test(mp4[0])) {
    return { direct_access_url: mp4[0] };
  }
  return null;
}

function redirectTarget(res, currentUrl) {
  if (res.status >= 300 && res.status < 400 && res.location) {
    return absoluteUrl(currentUrl, res.location);
  }
  if (res.status === 200 && /Redirecting/i.test(res.body.slice(0, 600))) {
    const m = res.body.match(/window\.location\.href\s*=\s*["'](https?:\/\/[^"']+)["']/i);
    if (m) {
      return m[1];
    }
  }
  return "";
}

// Validate an HLS master via host.fetchPlaylist (credentials injected).
// Returns playlist text on success, "" when the line is dead, null when the
// host has no fetchPlaylist so the caller keeps the proven order.
function checkHostPlaylist(url, referer) {
  if (typeof host.fetchPlaylist !== "function") {
    return null;
  }
  try {
    const result = host.fetchPlaylist({
      url,
      referer,
      credentials: { userAgent, referer, origin: originOf(referer) },
    });
    const text = String((result && result.playlist) || "").trim();
    return text.indexOf("#EXTM3U") === 0 ? text : "";
  } catch (e) {
    return "";
  }
}

function resolveVoe(embedUrl) {
  let current = embedUrl;
  let referer = getBase() + "/";
  for (let hop = 0; hop < 4; hop++) {
    let res;
    try {
      res = fetchExternal(current, referer);
    } catch (e) {
      if (!allowDynamicHost(current)) {
        throw e;
      }
      res = fetchExternal(current, referer);
    }
    const next = redirectTarget(res, current);
    if (next && next !== current) {
      referer = originOf(current) + "/";
      current = next;
      continue;
    }
    if (res.status === 404 || res.status === 410) {
      // VOE file deleted upstream (embed redirects to the current VOE domain
      // and answers 404 "Not found"): no line can ever play. Signal it
      // distinctly so resolveMedia reports it plainly instead of handing
      // the dead embed to the WebView fallback, which black-screens.
      const err = new Error("SOURCE_DELETED");
      err.sourceDeleted = true;
      throw err;
    }
    if (res.status !== 200) {
      return null;
    }
    const data = decodeVoe(res.body);
    if (!data) {
      return null;
    }
    const pageUrl = res.url || current;
    const hls = String(data.source || "");
    const mp4 = String(data.direct_access_url || "");
    if (!hls && !mp4) {
      return null;
    }
    // VOE signed URLs bind the egress ASN/IP class (params s/e/asn/i), so a
    // line minted on one exit can be refused on another: playback was
    // intermittent on device (worked, then stopped). Validate the HLS
    // master through the host playlist fetch (credentials injected) before
    // returning it; if it does not answer, put the mp4 direct link first
    // and keep HLS as the fallback route instead.
    if (hls && mp4 && hls !== mp4) {
      const playlist = checkHostPlaylist(hls, pageUrl);
      if (playlist) {
        const media = mediaResult(hls, pageUrl, playlist);
        media.variants = [mediaResult(mp4, pageUrl)];
        return media;
      }
      if (playlist === null) {
        // Host cannot validate (older host): keep the device-proven order.
        const media = mediaResult(hls, pageUrl);
        media.variants = [mediaResult(mp4, pageUrl)];
        return media;
      }
      const media = mediaResult(mp4, pageUrl);
      media.variants = [mediaResult(hls, pageUrl)];
      return media;
    }
    return mediaResult(hls || mp4, pageUrl);
  }
  return null;
}

function resolvePlayer(player, pageUrl) {
  switch (player.kind) {
    case "direct":
      return mediaResult(player.url, getBase() + "/");
    case "oct":
      return resolveOct(player.url);
    case "playlist":
      return mediaResult(player.url, originOf(player.url) + "/");
    case "kbjphp":
      return resolveKbjPhp(player.url);
    case "splay":
      return resolveSplay(player.url, pageUrl);
    case "siteembed":
      return resolveSiteEmbed(player.url, pageUrl);
    default: {
      const u = player.url;
      if (/\.(?:mp4|m3u8)(?:\?|$)/i.test(u)) {
        return mediaResult(u, getBase() + "/");
      }
      if (/\/embed\/ppcheck-prox\.php/i.test(u)) {
        return mediaResult(u, originOf(u) + "/");
      }
      if (isBrokenEmbed(u)) {
        return null;
      }
      if (/\/embed\/splay\.php/i.test(u)) {
        return resolveSplay(u, pageUrl);
      }
      if (/\/embed\/[a-z0-9_-]+\.php(?:[?#]|$)/i.test(u) && isSiteHost(hostnameOf(u))) {
        return resolveSiteEmbed(u, pageUrl);
      }
      if (/\/embed\/oct\d*-?play\.php/i.test(u) && queryParam(u, "token")) {
        return resolveOct(u);
      }
      if (/dood\.(?:ws|to|watch|so|la|re)\//i.test(u) || /streamtape\.com\//i.test(u)) {
        return resolveLegacyHost(u);
      }
      // One retry: VOE embed fetches intermittently fail/rate-limit, and a
      // fresh fetch also mints a fresh signed line for the current egress.
      return resolveVoe(u) || resolveVoe(u);
    }
  }
}

// dood / streamtape keep their old handling: try to read a direct file, else WebView fallback.
function resolveLegacyHost(embedUrl) {
  try {
    const res = fetchExternal(embedUrl, getBase() + "/");
    const m = res.body.match(/https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)[^\s"'<>\\]*/i);
    if (m) {
      return mediaResult(m[0], embedUrl);
    }
  } catch (e) {}
  return null;
}

function detailPath(sourceId) {
  const encoded = encodeURIComponent(sourceId).replace(/%2F/gi, "/");
  return "/video/" + encoded + "/";
}

function loadDetailPage(sourceId) {
  const result = fetchPage(detailPath(sourceId));
  if (result.notFound) {
    throw new Error("视频不存在或已删除");
  }
  return result;
}

function rememberPlayers(sourceId, players, pageUrl) {
  try {
    cacheSet("players:v5:" + sourceId, JSON.stringify({ players, pageUrl }), 10 * 60 * 1000);
  } catch (e) {}
}

function recallPlayers(sourceId) {
  const raw = cacheGet("players:v5:" + sourceId);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function parseDetail(body, sourceId, pageUrl) {
  const meta = {};
  const metaRe = /<meta\b[^>]*>/gi;
  let m;
  while ((m = metaRe.exec(body)) !== null) {
    const key = firstNonEmpty(attrOf(m[0], "property"), attrOf(m[0], "name"));
    const value = decodeEntities(attrOf(m[0], "content")).trim();
    if (key && value && !meta[key]) {
      meta[key] = value;
    }
  }
  let title = "";
  const h1 = body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1) {
    title = stripTags(h1[1]);
  }
  if (!title) {
    const t = body.match(/<article\b[\s\S]*?<header\b[^>]*>[\s\S]*?<title>([\s\S]*?)<\/title>/i);
    if (t) {
      title = stripTags(t[1]);
    }
  }
  title =
    truncate(
      firstNonEmpty(title, meta["og:title"], meta["twitter:title"])
        .replace(/\s*[–—|-]\s*Korean\s*BJ.*$/i, "")
        .trim(),
      240
    ) || titleFromSlug(sourceId);

  let cover = cleanCover(firstNonEmpty(meta["og:image"], meta["twitter:image"]), pageUrl);

  let onlineDate = normalizeDate(meta["article:published_time"] || "");
  if (!onlineDate) {
    const time = body.match(/<time\b[^>]*datetime\s*=\s*["']([^"']+)["']/i);
    if (time) {
      onlineDate = normalizeDate(time[1]);
    }
  }

  const tags = [];
  const tagRe = /<a\b[^>]*href\s*=\s*["'][^"']*\/(?:tag|category|actor)\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((m = tagRe.exec(body)) !== null) {
    const t = stripTags(m[1]);
    if (t && t.length < 40 && tags.indexOf(t) < 0) {
      tags.push(t);
    }
  }

  const players = findPlayers(body, pageUrl);
  rememberPlayers(sourceId, players, pageUrl);
  let primary = "";
  if (players.length > 0) {
    const p = players[0];
    if (p.kind === "direct") {
      primary = p.url;
    } else if (p.kind === "oct") {
      const r = resolveOct(p.url);
      primary = r ? r.url : "";
    } else if (p.kind === "kbjphp") {
      const r = resolveKbjPhp(p.url);
      primary = r ? r.url : "";
    } else {
      primary = p.url;
    }
  }

  const drama = {
    id: host.dramaId(sourceId),
    source: host.source,
    sourceId,
    title,
    name: title,
    intro: firstNonEmpty(meta["og:description"], meta["description"], title),
    desc: firstNonEmpty(meta["og:description"], meta["description"], title),
    cover,
    totalEpisode: 1,
    categoryName: "Korean BJ",
    tags: tags.slice(0, 15),
    onlineDate,
    releaseStatus: "finished",
    badge: "KBJ",
  };
  const chapters = [
    {
      id: host.chapterId(sourceId, "1"),
      source: host.source,
      title: "播放",
      currentEpisode: 1,
      pageUrl,
      videoUrl: primary,
    },
  ];
  return { drama, chapters };
}

function sourceIdFromTask(task) {
  const chapter = task.chapter || {};
  const fromChapter = String(chapter.id || "");
  const dramaId = String(task.dramaId || task.dramaID || "");
  let id = dramaId;
  if (!id && fromChapter) {
    id = fromChapter;
  }
  const parts = id.split(":");
  if (parts.length >= 2) {
    let rest = parts.slice(1);
    if (!dramaId && rest.length >= 2) {
      rest = rest.slice(0, rest.length - 1);
    }
    return rest.join(":").trim();
  }
  return "";
}

module.exports = {
  validCategory(category) {
    category = normalizeCategoryId(category);
    if (category === "all") {
      return true;
    }
    // Only listed categories are valid. Removed ones (winktv, bj-dance, asmr,
    // kbj-couples) must report invalid so the app drops their stale tabs
    // instead of keeping empty partitions from the old version.
    return categoryList.some((c) => c.id === category);
  },

  categories() {
    return categoryList.map((c) => ({ id: c.id, name: c.name }));
  },

  catalogPage(page, category) {
    page = Math.max(1, parseInt(page, 10) || 1);
    category = normalizeCategoryId(category);
    try {
      const result = fetchCategoryPage(category, page);
      if (result.notFound) {
        if (page <= 1 && category !== "all") {
          return { items: [], hasMore: false };
        }
        return { items: [], hasMore: false };
      }
      const rawItems = parseListItems(result.body, result.url);
      const items = filterKnownDead(rawItems);
      return { items, hasMore: rawItems.length > 0 && hasMoreFromBody(result.body, page) };
    } catch (error) {
      const msg = String((error && error.message) || error || "");
      if (/Cloudflare|拦截|无法访问/i.test(msg)) {
        throw new Error(msg);
      }
      throw new Error("列表加载失败: " + msg.slice(0, 120));
    }
  },

  search(page, query) {
    page = Math.max(1, parseInt(page, 10) || 1);
    query = String(query || "").trim();
    if (query === "") {
      return { items: [], hasMore: false };
    }
    const path =
      page <= 1
        ? "/?s=" + encodeURIComponent(query)
        : "/page/" + page + "/?s=" + encodeURIComponent(query);
    const result = fetchPage(path);
    if (result.notFound) {
      return { items: [], hasMore: false };
    }
    const rawItems = parseListItems(result.body, result.url);
    const items = filterKnownDead(rawItems);
    return { items, hasMore: rawItems.length > 0 && hasMoreFromBody(result.body, page) };
  },

  detail(sourceId) {
    sourceId = String(sourceId || "").trim();
    if (!sourceId || sourceId.length < 2) {
      throw new Error("无效的视频 ID");
    }
    const result = loadDetailPage(sourceId);
    return parseDetail(result.body, sourceId, result.url);
  },

  resolveMedia(task) {
    task = task || {};
    const chapter = task.chapter || {};
    const sourceId = sourceIdFromTask(task);
    const pageUrl = firstNonEmpty(chapter.pageUrl, sourceId ? getBase() + detailPath(sourceId) : "");
    const chapterUrl = firstNonEmpty(chapter.videoUrl, "");

    // No media cache: signed lines bind the egress ASN/IP class, so a cached
    // address minted on one exit is refused after the exit changes — the
    // sample video played once on device, then stopped. Every play resolves
    // fresh: fresh detail page first, cached players/chapter only as
    // fallback when the detail fetch itself fails.
    let info = null;
    let freshDetail = false;
    if (pageUrl) {
      try {
        const result = fetchPage(pageUrl.replace(/^https?:\/\/[^/]+/i, "") || pageUrl);
        if (result.notFound) {
          if (sourceId) {
            cacheSet("players:v5:" + sourceId, "", 1);
          }
          throw new Error("视频不存在或已删除");
        }
        freshDetail = true;
        info = { players: findPlayers(result.body, result.url), pageUrl: result.url };
        if (sourceId && info.players.length > 0) {
          rememberPlayers(sourceId, info.players, info.pageUrl);
        }
      } catch (e) {
        if (/不存在或已删除/.test(String((e && e.message) || e))) {
          throw e;
        }
        info = sourceId ? recallPlayers(sourceId) : null;
      }
    }
    if ((!info || !info.players || info.players.length === 0) && /^https?:\/\//i.test(chapterUrl) && /\.(?:mp4|m3u8)(?:\?|$)/i.test(chapterUrl) && !/\/embed\//i.test(chapterUrl)) {
      info = { players: [{ kind: "direct", url: chapterUrl }], pageUrl };
    }
    if ((!info || !info.players || info.players.length === 0) && /^https?:\/\//i.test(chapterUrl) && /\/embed\/|\/e\//i.test(chapterUrl)) {
      let kind = "embed";
      if (/\/embed\/splay\.php/i.test(chapterUrl)) kind = "splay";
      else if (/\/embed\/[a-z0-9_-]+\.php(?:[?#]|$)/i.test(chapterUrl) && isSiteHost(hostnameOf(chapterUrl))) kind = "siteembed";
      else if (/\/embed\/oct\d*-?play\.php/i.test(chapterUrl)) kind = "oct";
      else if (/\/embed\/kbj\.php/i.test(chapterUrl)) kind = "kbjphp";
      else if (/\/embed\/ppcheck-prox\.php/i.test(chapterUrl)) kind = "playlist";
      info = { players: isBrokenEmbed(chapterUrl) ? [] : [{ kind, url: chapterUrl }], pageUrl };
    }
    if (!info || !info.players || info.players.length === 0) {
      if (!pageUrl) {
        throw new Error("未解析到可播放地址");
      }
      const result = fetchPage(pageUrl.replace(/^https?:\/\/[^\/]+/i, "") || pageUrl);
      if (result.notFound) {
        throw new Error("视频不存在或已删除");
      }
      freshDetail = true;
      info = { players: findPlayers(result.body, result.url), pageUrl: result.url };
      if (sourceId) {
        rememberPlayers(sourceId, info.players, info.pageUrl);
      }
    }

    let lastError = null;
    const tryPlayers = (players, fromUrl) => {
      for (const player of players) {
        try {
          const resolved = resolvePlayer(player, fromUrl || pageUrl);
          if (resolved && resolved.url && !isExpiredUrl(resolved.url)) {
            return resolved;
          }
        } catch (e) {
          lastError = e;
        }
      }
      return null;
    };
    let media = tryPlayers(info.players, info.pageUrl);
    if (media) {
      return media;
    }

    // Cached players/tokens go stale and posts get deleted: refetch the detail
    // page once and retry with whatever players it has now, instead of failing
    // on the same dead addresses until the caches expire.
    if (!freshDetail && pageUrl) {
      const result = fetchPage(pageUrl.replace(/^https?:\/\/[^\/]+/i, "") || pageUrl);
      if (result.notFound) {
        if (sourceId) {
          cacheSet("players:v5:" + sourceId, "", 1);
        }
        throw new Error("视频不存在或已删除");
      }
      const freshPlayers = findPlayers(result.body, result.url);
      if (sourceId) {
        rememberPlayers(sourceId, freshPlayers, result.url);
      }
      if (freshPlayers.length > 0) {
        info = { players: freshPlayers, pageUrl: result.url };
        media = tryPlayers(freshPlayers, result.url);
        if (media) {
          return media;
        }
      }
    }

    if (lastError && lastError.sourceDeleted) {
      markSourceDead(sourceId);
      throw new Error("视频源已删除（播放器文件不存在），这个视频播不了");
    }

    // Last resort: let the host try the embed page.
    for (const player of info.players) {
      if (player.kind === "embed" && isHttpUrl(player.url)) {
        try {
          return host.prepareWebMedia({ url: player.url, referer: getBase() + "/" }, channel);
        } catch (e) {
          lastError = e;
        }
      }
    }
    const reason = lastError ? ": " + String(lastError.message || lastError).slice(0, 100) : "";
    throw new Error("未解析到可播放地址（站点可能启用了 Cloudflare 或播放器变更）" + reason);
  },
};
