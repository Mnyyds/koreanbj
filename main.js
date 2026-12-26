const siteCandidates = [
  "https://koreanbj.live",
  "https://kbjclub.club",
  "https://ww1.koreanbj.club",
  "https://ww2.koreanbj.club",
  "https://koreanbj.club",
  "https://www.koreanbj.club",
];
const userAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36";
const channel = "KoreanBJ";

const slugPattern = /^[a-z0-9][a-z0-9._%-]{0,200}$/i;
const m3u8Pattern = /https?:\/\/[^\s"'<>\\]+\.m3u8[^\s"'<>\\]*/gi;
const mp4Pattern = /https?:\/\/[^\s"'<>\\]+\.mp4[^\s"'<>\\]*/gi;
const iframeSrcPattern = /<iframe[^>]+src=["']([^"']+)["']/gi;
const voePattern = /https?:\/\/(?:[a-z0-9-]+\.)?(?:voe\.sx|jilliadesk\.com)\/[a-zA-Z0-9]+/gi;
const doodPattern = /https?:\/\/(?:[a-z0-9-]+\.)?dood\.(?:ws|to|watch|so)\/[eE]\/[a-zA-Z0-9]+/gi;

const categoryList = [
  { id: "latest", name: "最新", path: "/" },
  { id: "popular", name: "热门", path: "/?filter=popular" },
  { id: "most-viewed", name: "最多观看", path: "/?filter=most-viewed" },
  { id: "longest", name: "最长", path: "/?filter=longest" },
  { id: "random", name: "随机", path: "/?filter=random" },
  { id: "korean-bj", name: "Korean BJ", path: "/category/korean-bj/" },
  { id: "onlyfans", name: "OnlyFans", path: "/category/onlyfans/" },
  { id: "fantrie", name: "Fantrie", path: "/category/fantrie/" },
  { id: "amateur-porn", name: "Amateur", path: "/category/amateur-porn/" },
  { id: "masturbating", name: "Masturbating", path: "/category/masturbating/" },
  { id: "nude", name: "Nude", path: "/category/nude/" },
  { id: "pov", name: "POV", path: "/category/pov/" },
  { id: "premium", name: "Premium", path: "/category/premium/" },
  { id: "stripchat", name: "Stripchat", path: "/category/stripchat/" },
  { id: "twitch", name: "Twitch", path: "/category/twitch/" },
  { id: "kpop-deepfake", name: "Kpop Deepfake", path: "/category/kpop-deepfake/" },
];

function truncate(text, limit) {
  const trimmed = String(text || "").trim();
  const characters = Array.from(trimmed);
  return characters.length <= limit ? trimmed : characters.slice(0, limit).join("") + "...";
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }
  return "";
}

function pad2(value) {
  return value < 10 ? "0" + value : String(value);
}

function normalizeDate(text) {
  const matches = String(text || "").trim().match(/\d{4}-\d{1,2}-\d{1,2}/g) || [];
  for (const match of matches) {
    const [year, month, day] = match.split("-").map((part) => parseInt(part, 10));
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

function parseAddress(raw) {
  try {
    return host.parseUrl(String(raw || "").trim());
  } catch (error) {
    return null;
  }
}

function httpAddress(raw) {
  const parsed = parseAddress(raw);
  return (
    parsed !== null &&
    (parsed.scheme === "http" || parsed.scheme === "https") &&
    parsed.hostname !== "" &&
    !parsed.userInfo
  );
}

function coverAddress(...values) {
  for (let value of values) {
    value = typeof value === "string" ? value.trim() : "";
    if (value === "" || value.length > 8192) {
      continue;
    }
    if (value.startsWith("//")) {
      value = "https:" + value;
    }
    if (value.startsWith("data:")) {
      continue;
    }
    if (httpAddress(value)) {
      return value.replace(/^http:/, "https:");
    }
  }
  return "";
}

function originalCover(url) {
  // 实测：封面原图约 10KB，-640x360 变体 404，只用原图并剥旧尺寸后缀。
  // 同路径封面在 koreanbj.club 是 Cloudflare HIT + 1 年缓存，live 多为
  // MISS + 4 小时，统一改 club 主机提速（旧缓存封面也经此归一）。
  return String(url || "")
    .replace(
      /(\/wp-content\/uploads\/.+?)-\d+x\d+(\.(?:webp|jpe?g|png))/i,
      "$1$2"
    )
    .replace(
      /^https?:\/\/(?:[a-z0-9-]+\.)?(?:koreanbj\.(?:live|club)|kbjclub\.club)(\/(?:wp-content\/uploads|thumb-webp)\/)/i,
      "https://koreanbj.club$1"
    );
}

function registerDynamicHosts(urls) {
  // VOE embed 会 302 到轮换域名、媒体在动态 CDN 域名，都不在静态白名单；
  // 先登记动态域名再请求/返回，否则核心直接拦（部分视频无法播放主因）。
  // 批量登记里只要有一个域名被别的模块静态声明/格式不合，整批都会失败，
  // 所以批量失败后逐个登记，保住能登记的（尤其当前跳转目标）。
  try {
    const existing = [];
    const wanted = [];
    const add = (list, h) => {
      h = String(h || "").toLowerCase();
      if (h && list.indexOf(h) < 0) list.push(h);
    };
    for (const h of host.dynamicHosts() || []) add(existing, h);
    for (const u of urls || []) {
      const parsed = parseAddress(u);
      if (parsed && parsed.hostname) add(wanted, parsed.hostname);
    }
    const fresh = wanted.filter((h) => existing.indexOf(h) < 0);
    if (fresh.length === 0) return;
    // 给新域名留位：旧的只保留最近 6 个，避免上限 8 被历史域名占满。
    const base = existing.slice(-Math.max(0, 8 - fresh.length));
    try {
      host.setDynamicHosts(base.concat(fresh).slice(-8));
      return;
    } catch (error) {}
    let current = base.slice();
    for (const h of fresh) {
      try {
        host.setDynamicHosts(current.concat([h]).slice(-8));
        current = current.concat([h]).slice(-8);
      } catch (error) {}
    }
  } catch (error) {}
}

function voeDecode(body) {
  // VOE 播放器页把源藏在混淆 JSON：ROT13→去标记→base64→字符-3→倒序→base64。
  const m = String(body || "").match(
    /<script[^>]*type=["']application\/json["'][^>]*>\s*(\[[\s\S]*?\])\s*<\/script>/i
  );
  if (!m) return [];
  try {
    let obf = JSON.parse(m[1])[0];
    if (typeof obf !== "string") return [];
    obf = obf.replace(/[a-zA-Z]/g, (c) => {
      const base = c <= "Z" ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
    });
    for (const pat of ["@$", "^^", "~@", "%?", "*~", "!!", "#&"]) {
      obf = obf.split(pat).join("");
    }
    const b64 = (x) => {
      x += "=".repeat((4 - (x.length % 4)) % 4);
      return host.utf8Decode(host.base64Decode(x));
    };
    let text = b64(obf);
    text = Array.from(text)
      .map((c) => String.fromCharCode(c.charCodeAt(0) - 3))
      .join("")
      .split("")
      .reverse()
      .join("");
    const data = JSON.parse(b64(text));
    return [data.source, data.direct_access_url].filter(
      (u) => typeof u === "string" && u !== ""
    );
  } catch (error) {
    return [];
  }
}

function absoluteUrl(base, ref) {
  ref = String(ref || "").trim();
  if (ref === "") {
    return "";
  }
  if (ref.startsWith("//")) {
    return "https:" + ref;
  }
  const parsed = parseAddress(ref);
  if (!parsed) {
    return ref;
  }
  let resolved = parsed.href;
  if (parsed.scheme === "") {
    try {
      resolved = host.resolveUrl(base, ref);
    } catch (error) {
      return ref;
    }
  }
  return resolved.replace(/^http:/, "https:");
}

function htmlTree(body) {
  if (body.length > 4 << 20) {
    throw new Error("站源页面过大");
  }
  const root = host.parseHtml(body);
  const pending = [root];
  while (pending.length > 0) {
    const node = pending.pop();
    for (const child of node.children || []) {
      child.parent = node;
      pending.push(child);
    }
  }
  return root;
}

function htmlNodes(root, match) {
  const found = [];
  if (!root) {
    return found;
  }
  const stack = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (match(node)) {
      found.push(node);
    }
    const children = node.children || [];
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push(children[i]);
    }
  }
  return found;
}

function htmlNodesLimited(root, match, limit) {
  const found = [];
  if (!root) return found;
  const stack = [root];
  let scanned = 0;
  while (stack.length > 0 && scanned < limit) {
    const node = stack.pop();
    scanned++;
    if (match(node)) found.push(node);
    const children = node.children || [];
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
  }
  return found;
}

function tagged(tag) {
  return (node) => node && node.tag === tag;
}

function htmlAttr(node, name) {
  if (!node || !node.attrs) {
    return "";
  }
  const value = node.attrs[name] || node.attrs[name.toLowerCase()];
  return typeof value === "string" ? value : "";
}

function htmlClass(node, name) {
  const cls = htmlAttr(node, "class");
  if (cls === "") {
    return false;
  }
  return (" " + cls + " ").indexOf(" " + name + " ") >= 0;
}

function htmlText(node) {
  if (!node) {
    return "";
  }
  if (typeof node.text === "string") {
    return node.text.replace(/\s+/g, " ").trim();
  }
  let text = "";
  for (const child of node.children || []) {
    text += " " + htmlText(child);
  }
  return text.replace(/\s+/g, " ").trim();
}

function siteBase() {
  const remembered = String(host.loadState("site") || "").trim();
  if (remembered && siteCandidates.indexOf(remembered) >= 0) {
    return remembered;
  }
  return siteCandidates[0];
}

function rememberSite(url) {
  const parsed = parseAddress(url);
  if (!parsed) {
    return;
  }
  const base = parsed.scheme + "://" + parsed.hostname;
  if (siteCandidates.indexOf(base) >= 0) {
    host.saveState("site", base);
  }
}

function fetchPage(path, referer) {
  // 分区加载慢主因：旧版每页依次试 直连→指纹→fetchText，某一路在真机
  // 被拦/挂住时要等它超时才换下一路，6 个域名轮一遍更久。
  // 改：每路限时 8 秒，记住上次成功的方法+域名，下次先走它；
  // fetchText 只作最后兜底。
  const bases = [siteBase()].concat(siteCandidates.filter((b) => b !== siteBase()));
  const headersFor = (base) => ({
    "User-Agent": userAgent,
    Referer: referer || base + "/",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
  });
  const rememberedRoute = String(host.loadState("route") || "");
  const routes = rememberedRoute === "direct" ? [true, false] : [false, true];
  let lastError = null;
  const accept = (body, url, route) => {
    if (/just a moment|cf-browser-verification|attention required|you have been blocked/i.test(body.slice(0, 2500))) {
      lastError = new Error("Cloudflare 拦截，请换网络或稍后重试");
      return null;
    }
    if (body.length < 200) {
      lastError = new Error("页面内容过短");
      return null;
    }
    rememberSite(url);
    if (route) {
      try { host.saveState("route", route); } catch (error) {}
    }
    return { body, url, base: siteBase() };
  };
  for (const base of bases) {
    const url = path.startsWith("http") ? path : base + path;
    for (const direct of routes) {
      try {
        const res = host.fetch({
          url,
          method: "GET",
          direct,
          followRedirects: true,
          timeoutMs: 6000,
          headers: headersFor(base),
        });
        if (res && res.status === 200) {
          const got = accept(String(res.body || ""), res.url || url, direct ? "direct" : "finger");
          if (got) return got;
        }
      } catch (error) {
        lastError = error;
      }
    }
    if (path.startsWith("http")) break;
  }
  // fetchText 只作最后兜底：它自带重试，放中间会挡住后面的快镜像域名，
  // 一页要多等一整轮。所有域名/路线都失败才用它。
  for (const base of bases.slice(0, 2)) {
    const url = path.startsWith("http") ? path : base + path;
    try {
      const result = host.fetchText({
        url,
        referer: referer || base + "/",
        userAgent,
      });
      const got = accept(String((result && result.body) || ""), (result && result.url) || url, "");
      if (got) return got;
    } catch (error) {
      lastError = error;
    }
    if (path.startsWith("http")) break;
  }
  throw lastError || new Error("无法访问 KoreanBJ");
}

function videoSlugFromHref(href) {
  const parsed = parseAddress(href);
  if (!parsed) {
    return "";
  }
  const segments = String(parsed.path || "")
    .split("/")
    .filter((s) => s !== "");
  // /video/slug/ or /video/slug
  if (segments.length >= 2 && segments[0].toLowerCase() === "video") {
    const slug = decodeURIComponent(segments[1]).trim();
    if (slug && slug.length >= 2 && !/^(actor|author|page|tag|category)$/i.test(slug)) {
      return slug;
    }
  }
  return "";
}

function parseDurationBadge(text) {
  const m = String(text || "").match(/(\d{1,2}:)?\d{1,2}:\d{2}/);
  return m ? m[0] : "";
}

function parseListItems(body, baseUrl) {
  const document = htmlTree(body);
  const items = [];
  const seen = new Set();

  const anchors = htmlNodes(document, tagged("a"));
  // 同一卡片的多个链接共用父级扫描结果，避免每条都全子树重扫（goja 慢）。
  const headingCache = new Map();
  const coverCache = new Map();
  const badgeCache = new Map();
  for (const anchor of anchors) {
    const rawHref = htmlAttr(anchor, "href");
    // 先粗筛：非 /video/ 链接（导航/广告/标签）不做地址解析，省 goja 开销。
    if (rawHref.indexOf("/video/") < 0) continue;
    const href = absoluteUrl(baseUrl, rawHref);
    const slug = videoSlugFromHref(href);
    if (!slug || seen.has(slug.toLowerCase())) {
      continue;
    }

    // 卡片链接自带 title 属性，直接用；没有才扫附近标题（旧版每条都扫，
    // 卡片里还有大段脚本/样式，goja 全子树扫描是列表解析慢的主因）。
    let title = htmlAttr(anchor, "title").trim();
    let parent = anchor.parent;
    for (let depth = 0; title.length < 4 && depth < 4 && parent; depth++) {
      let best = headingCache.get(parent);
      if (best === undefined) {
        best = "";
        for (const node of htmlNodesLimited(parent, (n) => n.tag === "h2" || n.tag === "h3" || n.tag === "h4", 300)) {
          const t = htmlText(node);
          if (t.length > best.length) best = t;
        }
        headingCache.set(parent, best);
      }
      if (best.length > title.length && best.length >= 4) title = best;
      parent = parent.parent;
    }

    if (title.length < 2) {
      title = slug.replace(/[-_]+/g, " ");
    }
    // Skip pure nav
    if (/^(home|tags|info|login|register|next|prev|page|category|skip)/i.test(title.trim())) {
      continue;
    }

    seen.add(slug.toLowerCase());

    let cover = "";
    const coverScopes = [anchor];
    parent = anchor.parent;
    for (let depth = 0; depth < 4 && parent; depth++) {
      coverScopes.push(parent);
      parent = parent.parent;
    }
    for (const scope of coverScopes) {
      let imgs = coverCache.get(scope);
      if (!imgs) {
        imgs = htmlNodesLimited(scope, tagged("img"), 300);
        coverCache.set(scope, imgs);
      }
      for (const img of imgs) {
        const src = firstNonEmpty(
          htmlAttr(img, "data-src"),
          htmlAttr(img, "data-lazy-src"),
          htmlAttr(img, "data-original"),
          htmlAttr(img, "src")
        );
        if (
          src &&
          !src.startsWith("data:") &&
          !/\.gif(\?|$)/i.test(src) &&
          !/(^|[/_-])(avatar|emoji|icon|logo|ads|spinner|placeholder)([/_.-]|$)/i.test(src)
        ) {
          cover = originalCover(coverAddress(absoluteUrl(baseUrl, src)));
          if (cover) {
            break;
          }
        }
      }
      if (cover) {
        break;
      }
    }

    // 时长只看卡片内 class=duration 的小节点，不再把整个卡片（含脚本/
    // 样式文本）拼成字符串再正则。
    let badge = "";
    parent = anchor;
    for (let depth = 0; depth < 3 && parent; depth++) {
      let dur = badgeCache.get(parent);
      if (dur === undefined) {
        dur = "";
        for (const node of htmlNodesLimited(parent, (n) => htmlClass(n, "duration"), 200)) {
          dur = parseDurationBadge(htmlText(node));
          if (dur) break;
        }
        badgeCache.set(parent, dur);
      }
      if (dur) {
        badge = dur;
        break;
      }
      parent = parent.parent;
    }

    items.push({
      id: host.dramaId(slug),
      source: host.source,
      sourceId: slug,
      title: truncate(title, 200),
      name: truncate(title, 200),
      cover,
      totalEpisode: 1,
      badge: badge || "KBJ",
      categoryName: "Korean BJ",
    });
  }

  return items;
}

function hasMoreFromBody(body) {
  return (
    /rel=["']next["']/i.test(body) ||
    /class=["'][^"']*next[^"']*["']/i.test(body) ||
    />\s*Next\s*</i.test(body) ||
    /\/page\/\d+/i.test(body)
  );
}

function categoryPath(category, page) {
  page = Math.max(1, parseInt(page, 10) || 1);
  const entry = categoryList.find((c) => c.id === category);
  let path = entry ? entry.path : "/";
  if (category && category !== "latest" && category !== "" && !entry) {
    path = "/category/" + encodeURIComponent(category) + "/";
  }
  if (page <= 1) {
    return path;
  }
  if (path === "/") {
    return "/page/" + page + "/";
  }
  if (path.indexOf("/?filter=") === 0) {
    return "/page/" + page + "/" + path.slice(1);
  }
  return path.replace(/\/?$/, "/") + "page/" + page + "/";
}

function cleanMediaUrl(u) {
  u = String(u || "")
    .trim()
    .replace(/&amp;/gi, "&")
    .replace(/\\\//g, "/")
    .replace(/["']+$/, "");
  if (u.startsWith("//")) {
    u = "https:" + u;
  }
  return u.replace(/^http:/, "https:");
}

function isDirectMedia(url) {
  const parsed = parseAddress(url);
  if (!parsed || (parsed.scheme !== "http" && parsed.scheme !== "https")) {
    return false;
  }
  return /\.(?:m3u8|mp4)$/i.test(String(parsed.path || ""));
}

function isUnsignedWaifu(url) {
  // waifugifs 直链无签名 403，必须经 splay.php 播放器页换带 md5/expires 的签名链。
  return /waifugifs\.com/i.test(url) && !/[?&]md5=/i.test(url);
}

function embedParamMedia(url) {
  // 31cek: /embed/kbj.php?url=<mp4>&poster=...
  // splay: /embed/splay.php?v=<urlencoded mp4>&poster=...
  const parsed = parseAddress(url);
  if (!parsed) {
    return "";
  }
  const query = String(parsed.query || "");
  for (const pair of query.split("&")) {
    const eq = pair.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    const key = pair.slice(0, eq).toLowerCase();
    if (key !== "url" && key !== "v" && key !== "file") {
      continue;
    }
    let value = pair.slice(eq + 1);
    try {
      value = decodeURIComponent(value);
    } catch (error) {}
    value = cleanMediaUrl(value);
    if (isDirectMedia(value)) {
      return value;
    }
  }
  return "";
}

function extractMediaFromBody(body, pageUrl) {
  body = String(body || "").replace(/\\\//g, "/");
  const direct = [];
  const embeds = [];
  const push = (raw) => {
    let u = cleanMediaUrl(raw);
    if (!u) {
      return;
    }
    if (!/^https?:\/\//i.test(u)) {
      u = absoluteUrl(pageUrl || siteBase() + "/", u);
    }
    if (!httpAddress(u)) {
      return;
    }
    if (/test-videos\.co\.uk|bigbuckbunny|\/trailers\/|gravatar\.com/i.test(u)) {
      return;
    }
    const parsedPath = String((parseAddress(u) || {}).path || "");
    if (/\.(?:webm|gif|jpe?g|png|webp)$/i.test(parsedPath)) {
      return;
    }
    const param = embedParamMedia(u);
    if (param && direct.indexOf(param) < 0) {
      direct.push(param);
    }
    const list = isDirectMedia(u) ? direct : embeds;
    if (list.indexOf(u) < 0) {
      list.push(u);
    }
  };

  for (const u of voeDecode(body)) push(u);
  let m;
  const createdRe =
    /(?:setAttribute\(\s*["']src["']\s*,|\.src\s*=|contentURL["']?\s*[:=])\s*["']([^"']+)["']/gi;
  while ((m = createdRe.exec(body)) !== null) {
    if (/\/(?:embed|e)\/|\.(?:m3u8|mp4)(?:\?|$)|31cek|voe\.|dood\.|streamtape|io12379/i.test(m[1])) {
      push(m[1]);
    }
  }
  const iframeRe =
    /<iframe[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["']/gi;
  while ((m = iframeRe.exec(body)) !== null) {
    push(m[1]);
  }
  // Player 1 / Player 2 脚本变量
  const playerVarRe = /(?:selfhostURL|embedURL)\s*=\s*["']([^"']+)["']/gi;
  while ((m = playerVarRe.exec(body)) !== null) {
    push(m[1]);
  }
  // 播放器域名直链（31cek 为本站专用播放器，voe/dood/streamtape 同理）
  const embedRe =
    /https?:\/\/(?:[a-z0-9-]+\.)?(?:31cek\.xyz|voe\.sx|jilliadesk\.com|dood\.(?:ws|to|watch|so)|streamtape\.com|io12379storege\.xyz|kbjclub\.club)\/[^\s"'<>\\]+/gi;
  while ((m = embedRe.exec(body)) !== null) {
    push(m[0]);
  }
  const m3u8Re = new RegExp(m3u8Pattern.source, "gi");
  while ((m = m3u8Re.exec(body)) !== null) {
    push(m[0]);
  }
  const mp4Re = new RegExp(mp4Pattern.source, "gi");
  while ((m = mp4Re.exec(body)) !== null) {
    push(m[0]);
  }
  // data-src / source tags / JS 里 source.src = "..."
  const sourceRe = /<(?:source|video)[^>]+(?:src|data-src)=["']([^"']+)["']/gi;
  while ((m = sourceRe.exec(body)) !== null) {
    push(m[1]);
  }
  const fileRe = /(?:file|source|src)\s*[:=]\s*["'](https?:\/\/[^"']+\.(?:m3u8|mp4)[^"']*)["']/gi;
  while ((m = fileRe.exec(body)) !== null) {
    push(m[1]);
  }

  return direct.concat(embeds);
}

function fetchEmbedBody(embedUrl, referer) {
  // 必须 followRedirects：VOE embed（io12379storege.xyz/e/...）302 到轮换
  // 域名，不跟随核心直接报重定向异常；目标域名已在 resolveEmbed 里先登记
  // （或已静态声明），校验才放行。指纹/直连/fetchText 三路都试。
  const headers = {
    "User-Agent": userAgent,
    Referer: referer || siteBase() + "/",
    Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
  };
  for (const direct of [false, true]) {
    try {
      const res = host.fetch({
        url: embedUrl,
        method: "GET",
        direct,
        followRedirects: true,
        timeoutMs: 6000,
        headers,
      });
      const body = String((res && res.body) || "");
      if (body.length >= 200 && !/just a moment|cf-browser-verification/i.test(body.slice(0, 2500))) {
        if (res && res.url) registerDynamicHosts([res.url]);
        return body;
      }
    } catch (error) {}
  }
  try {
    const result = host.fetchText({
      url: embedUrl,
      referer: referer || siteBase() + "/",
      userAgent,
    });
    return String((result && result.body) || "");
  } catch (error) {
    return "";
  }
}

function redirectTarget(embedUrl, referer) {
  // 用 noRedirect 抓 Location 发现跳转目标。不能只靠 resolveRedirects：
  // 它走直连 HEAD（不走指纹/模块代理），真机上常被 Cloudflare 拦或超时，
  // 目标域名没登记，后面 fetch/fetchText 全被核心校验拦下，表现为
  // 「未解析到可播放地址」（Kpop Deepfake 全是 VOE embed，中招最明显）。
  const headers = {
    "User-Agent": userAgent,
    Referer: referer || siteBase() + "/",
    Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
  };
  for (const direct of [false, true]) {
    try {
      const res = host.fetch({
        url: embedUrl,
        method: "GET",
        direct,
        noRedirect: true,
        anyStatus: true,
        timeoutMs: 5000,
        headers,
      });
      const all = (res && res.headers) || {};
      let location = "";
      for (const key of Object.keys(all)) {
        if (key.toLowerCase() === "location") {
          const value = all[key];
          location = Array.isArray(value) ? String(value[0] || "") : String(value || "");
          break;
        }
      }
      if (location) {
        return { target: absoluteUrl(embedUrl, cleanMediaUrl(location)), body: "" };
      }
      if (res && res.url && res.url !== embedUrl) {
        return { target: res.url, body: "" };
      }
      // 没跳转且拿到页面正文：直接复用，不再让 fetchEmbedBody 重抓一遍
      // （旧版起播要把同一播放器页抓两遍）。
      const body = String((res && res.body) || "");
      if (res && res.status === 200 && body.length >= 200 &&
          !/just a moment|cf-browser-verification/i.test(body.slice(0, 2500))) {
        return { target: "", body };
      }
    } catch (error) {}
  }
  return { target: "", body: "" };
}

function mediaFromEmbedBody(body, pageUrl) {
  if (!body) return "";
  for (const u of extractMediaFromBody(body, pageUrl)) {
    if (isDirectMedia(u) && !isUnsignedWaifu(u)) {
      registerDynamicHosts([u]);
      return u;
    }
  }
  return "";
}

function resolveEmbed(embedUrl, referer) {
  const param = embedParamMedia(embedUrl);
  if (param && !isUnsignedWaifu(param)) {
    return param;
  }
  // 逐跳发现跳转：每跳先登记目标域名，再抓播放器页。
  const queue = [embedUrl];
  const seen = new Set(queue);
  for (let hop = 0; hop < 4 && queue.length > 0; hop++) {
    const current = queue.shift();
    const jump = redirectTarget(current, referer);
    if (jump.body) {
      const resolved = mediaFromEmbedBody(jump.body, current);
      if (resolved) return resolved;
    }
    const target = jump.target;
    if (target && target !== current) {
      registerDynamicHosts([target]);
      const resolved = mediaFromEmbedBody(fetchEmbedBody(target, referer), target);
      if (resolved) return resolved;
      if (!seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
      // 已知跳转目标时 current 只是跳转器，再抓它等于重复抓 target，跳过。
      continue;
    }
    if (!jump.body) {
      const resolved = mediaFromEmbedBody(fetchEmbedBody(current, referer), current);
      if (resolved) return resolved;
    }
  }
  // 最后再用 resolveRedirects 兜底（本地/部分网络下 HEAD 能通）。
  try {
    const jumps = host.resolveRedirects([embedUrl]) || [];
    registerDynamicHosts(jumps.concat([embedUrl]));
    for (const jump of jumps) {
      if (jump && jump !== embedUrl) {
        const resolved = mediaFromEmbedBody(fetchEmbedBody(jump, referer), jump);
        if (resolved) return resolved;
      }
    }
  } catch (error) {}
  return "";
}

function probeMedia(url, referer) {
  // 直链先探活：自托管 uploads 在 live 镜像 404、onlyfanleaks 个别失效，
  // 探不到就换下一个候选/embed，不把死链交给播放器。
  // 直连与指纹两路都试：真机直连被拦时指纹路可能通，反之亦然。
  registerDynamicHosts([url]);
  const remembered = String(host.loadState("route") || "");
  const routes = remembered === "finger" ? [false, true] : [true, false];
  for (const direct of routes) {
    try {
      const res = host.fetch({
        url,
        method: "GET",
        direct,
        followRedirects: true,
        anyStatus: true,
        timeoutMs: 4000,
        limit: 8192,
        headers: {
          "User-Agent": userAgent,
          Referer: referer || siteBase() + "/",
          Range: "bytes=0-1023",
        },
      });
      if (res && (res.status === 200 || res.status === 206)) {
        return true;
      }
    } catch (error) {}
  }
  return false;
}

function selfHostVariants(url) {
  // 自托管 mp4 只在 club 主站有，live 镜像 404；逐个主机试。
  const m = String(url || "").match(
    /^https?:\/\/(?:[a-z0-9-]+\.)?(?:koreanbj\.(?:live|club)|kbjclub\.club)(\/wp-content\/uploads\/.+\.mp4(?:\?.*)?)$/i
  );
  if (!m) return [url];
  return [
    "https://ww1.koreanbj.club" + m[1],
    "https://koreanbj.club" + m[1],
    "https://kbjclub.club" + m[1],
    url,
  ].filter((u, i, a) => a.indexOf(u) === i);
}

function parseDetail(body, sourceId, pageUrl) {
  const document = htmlTree(body);
  let title = "";
  for (const h1 of htmlNodes(document, tagged("h1"))) {
    const t = htmlText(h1);
    if (t.length > 2) {
      title = t;
      break;
    }
  }
  if (!title) {
    for (const h2 of htmlNodes(document, tagged("h2"))) {
      const t = htmlText(h2);
      if (t.length > 2) {
        title = t;
        break;
      }
    }
  }
  const meta = {};
  for (const node of htmlNodes(document, tagged("meta"))) {
    const key = firstNonEmpty(htmlAttr(node, "property"), htmlAttr(node, "name"));
    const value = htmlAttr(node, "content").trim();
    if (key && value) {
      meta[key] = value;
    }
  }
  title = truncate(
    firstNonEmpty(title, meta["og:title"], meta["twitter:title"]).replace(/\s*[–—|-]\s*Korean\s*BJ.*$/i, "").trim(),
    240
  ) || sourceId;

  let cover = originalCover(coverAddress(meta["og:image"], meta["twitter:image"]));
  if (!cover) {
    for (const img of htmlNodes(document, tagged("img"))) {
      const src = firstNonEmpty(htmlAttr(img, "data-src"), htmlAttr(img, "src"));
      if (src && /wp-content\/uploads/i.test(src) && !/avatar|emoji|icon/i.test(src)) {
        cover = originalCover(coverAddress(absoluteUrl(pageUrl, src)));
        if (cover) {
          break;
        }
      }
    }
  }

  let onlineDate = normalizeDate(meta["article:published_time"] || "");
  if (!onlineDate) {
    for (const t of htmlNodes(document, tagged("time"))) {
      onlineDate = normalizeDate(htmlAttr(t, "datetime") || htmlText(t));
      if (onlineDate) {
        break;
      }
    }
  }
  if (!onlineDate) {
    onlineDate = normalizeDate(body.slice(0, 8000));
  }

  const tags = [];
  for (const a of htmlNodes(document, tagged("a"))) {
    const href = htmlAttr(a, "href");
    if (/\/(?:tag|category|actor)\//i.test(href)) {
      const t = htmlText(a);
      if (t && t.length < 40 && tags.indexOf(t) < 0) {
        tags.push(t);
      }
    }
  }

  const mediaCandidates = extractMediaFromBody(body, pageUrl);
  let primaryMedia = "";
  for (const u of mediaCandidates) {
    if (isDirectMedia(u) && !isUnsignedWaifu(u)) {
      primaryMedia = u;
      break;
    }
  }
  if (!primaryMedia) {
    // 无签名直链（如 waifugifs）不能直接播，章节带 embed 页，
    // resolveMedia 时再经播放器页换签名链。
    for (const u of mediaCandidates) {
      if (!isDirectMedia(u)) {
        primaryMedia = u;
        break;
      }
    }
  }
  if (!primaryMedia && mediaCandidates.length > 0) {
    primaryMedia = mediaCandidates[0];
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
      videoUrl: primaryMedia || "",
    },
  ];

  return { drama, chapters, mediaCandidates };
}

module.exports = {
  coverAddress(drama, sourceId) {
    const cover = originalCover(coverAddress(drama && drama.cover));
    if (cover) {
      return cover;
    }
    if (sourceId) {
      const path =
        "/video/" + encodeURIComponent(sourceId).replace(/%2F/gi, "/") + "/";
      const result = fetchPage(path);
      const parsed = parseDetail(result.body, sourceId, result.url);
      return (parsed && parsed.drama && parsed.drama.cover) || "";
    }
    return "";
  },

  validCategory(category) {
    return !category || categoryList.some((c) => c.id === category);
  },

  categories() {
    return categoryList.map((c) => ({ id: c.id, name: c.name }));
  },

  catalogPage(page, category) {
    page = Math.max(1, parseInt(page, 10) || 1);
    category = category || "latest";
    // 目录短时内存缓存：切分区/翻页回来直接出，不重拉整页（2 分钟过期，
    // 新内容延迟最多 2 分钟；空结果不缓存）。
    const cacheKey = "catalog:" + category + ":" + page;
    try {
      const cached = host.cacheGet(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch (error) {}
    const path = categoryPath(category, page);
    const result = fetchPage(path);
    const items = parseListItems(result.body, result.url);
    const hasMore = items.length >= 10 && hasMoreFromBody(result.body);
    const out = { items, hasMore };
    if (items.length > 0) {
      try { host.cacheSet(cacheKey, JSON.stringify(out), 120000); } catch (error) {}
    }
    return out;
  },

  search(page, query) {
    page = Math.max(1, parseInt(page, 10) || 1);
    query = String(query || "").trim();
    if (query === "") {
      return { items: [], hasMore: false };
    }
    let path =
      page <= 1
        ? "/?s=" + encodeURIComponent(query)
        : "/page/" + page + "/?s=" + encodeURIComponent(query);
    const result = fetchPage(path);
    const items = parseListItems(result.body, result.url);
    const hasMore = items.length >= 8 && hasMoreFromBody(result.body);
    return { items, hasMore };
  },

  detail(sourceId) {
    sourceId = String(sourceId || "").trim();
    if (!sourceId || sourceId.length < 2) {
      throw new Error("无效的视频 ID");
    }
    const path = "/video/" + encodeURIComponent(sourceId).replace(/%2F/gi, "/") + "/";
    const result = fetchPage(path);
    if (/not found|找不到|404|page not found/i.test(result.body.slice(0, 3000)) && !/video|player|iframe/i.test(result.body)) {
      throw new Error("视频不存在或已删除");
    }
    return parseDetail(result.body, sourceId, result.url);
  },

  resolveMedia(task) {
    const chapter = task.chapter || {};
    const pageUrl = firstNonEmpty(chapter.pageUrl, "");
    const sourceId = String((task.dramaId || "").split(":").slice(1).join(":") || "").trim();

    const finish = (url, referer) => ({
      url: cleanMediaUrl(url),
      referer: referer || siteBase() + "/",
      quality: 0,
      credentials: {
        referer: referer || siteBase() + "/",
        userAgent,
        origin: siteBase(),
      },
      headers: {
        Referer: referer || siteBase() + "/",
        "User-Agent": userAgent,
      },
    });

    const attempt = (candidates, allowFallback) => {
      const seen = new Set();
      const unique = [];
      for (const u of candidates) {
        const key = String(u || "").trim();
        if (key && !seen.has(key)) {
          seen.add(key);
          unique.push(key);
        }
      }
      for (const u of unique.slice()) {
        const param = embedParamMedia(u);
        if (param && !seen.has(param)) {
          seen.add(param);
          unique.unshift(param);
        }
      }
      let firstDirect = "";
      let firstReferer = "";
      for (const u of unique) {
        if (isDirectMedia(u) && !isUnsignedWaifu(u)) {
          const referer = /onlyfanleaks\.me/i.test(u)
            ? "https://31cek.xyz/"
            : siteBase() + "/";
          for (const variant of selfHostVariants(u)) {
            if (!firstDirect) {
              firstDirect = variant;
              firstReferer = referer;
            }
            if (probeMedia(variant, referer)) {
              return finish(variant, referer);
            }
          }
        }
      }
      for (const u of unique) {
        if (isDirectMedia(u)) continue;
        const resolved = resolveEmbed(u, pageUrl || siteBase() + "/");
        if (resolved) return finish(resolved, u);
      }
      return allowFallback && firstDirect ? finish(firstDirect, firstReferer) : null;
    };

    // 先用章节自带地址解析（直链探活/embed 解析），成功直接起播，
    // 不重拉详情页——旧版直链每次起播先重拉一遍 200KB+ 详情页，
    // 是播放加载慢的主因。章节地址探活失败才拉详情找 embed 备选，
    // 未探活成功的直链兜底也只在详情试过后才用。
    const chapterUrl = chapter.videoUrl ? cleanMediaUrl(chapter.videoUrl) : "";
    if (chapterUrl) {
      const got = attempt([chapterUrl], false);
      if (got) return got;
    }
    let candidates = chapterUrl ? [chapterUrl] : [];
    if (pageUrl) {
      try {
        const result = fetchPage(pageUrl);
        const parsed = parseDetail(result.body, sourceId || "x", result.url);
        candidates = candidates.concat(parsed.mediaCandidates || []);
      } catch (error) {}
    }
    const got = attempt(candidates, true);
    if (got) return got;
    throw new Error("未解析到可播放地址（播放器可能已变更，请换一集或稍后重试）");
  },
};
