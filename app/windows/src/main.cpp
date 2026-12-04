// Heltava Native Preview — a real native Windows application (Win32). Pages are
// rendered by Microsoft Edge WebView2 (HTML/CSS/JavaScript, images, video) when
// the WebView2 runtime is present, with a WinHTTP readable-text fallback when it
// is not. WebView2 is a PREVIEW engine only: the production Heltava browser is
// the Gecko build (engine/gecko), which replaces this when compiled. Also
// provides a Heltava home screen with pinned bookmarks, real search (Heltava
// Engine dev backend on :8788 with web fallbacks), a News tab (BBC et al. RSS)
// and a Maps tab (OpenStreetMap).
#define UNICODE
#define _UNICODE
#define _WIN32_WINNT 0x0601
#include <windows.h>
#include <commctrl.h>
#include <winhttp.h>
#ifdef HELTAVA_WEBVIEW2
#include <WebView2.h>
#include <wrl.h>
#pragma comment(lib, "ole32.lib")
#pragma comment(lib, "oleaut32.lib")
#endif
#include <string>
#include <vector>
#include <thread>
#include <fstream>
#include <cwctype>
#include <cctype>
#include <cstdio>

static HINSTANCE g_inst;
static HWND g_main, g_tabs, g_addr, g_content, g_status, g_back, g_fwd;
static HWND g_results, g_snippet;
static HWND g_homeTitle, g_homeTag, g_homeSearch, g_homeGo, g_homePinsLabel, g_homeHint;
static HFONT g_font, g_fontMono, g_fontTitle;
static HBRUSH g_bgBrush, g_editBrush;

struct SearchResult { std::wstring title, url, snippet; };
struct Entry { std::wstring url, title, text; bool isSearch = false; bool isNews = false; std::vector<SearchResult> results; std::wstring source; };
struct Tab { std::vector<Entry> hist; int idx = -1; std::wstring title = L"New Tab"; };
static std::vector<Tab> g_tabList;
static int g_activeTab = 0;

static std::wstring Utf8ToWide(const std::string& s);
static std::string WideToUtf8(const std::wstring& w);

// ---- Settings (chosen in the first-run setup; persisted in settings.txt) ----
struct Settings {
  bool setupDone = false;
  int theme = 0;      // 0 dark, 1 light
  int accent = 0;     // index into ACCENTS
  int search = 0;     // 0 Heltava Engine, 1 DuckDuckGo, 2 Bing, 3 Google
  int startPage = 0;  // 0 Heltava Home, 1 Blank page
  bool restore = false;
};
static Settings g_set;
static const COLORREF ACCENTS[6] = { RGB(79,140,255), RGB(46,160,67), RGB(210,153,34), RGB(248,81,73), RGB(188,140,255), RGB(57,197,207) };
static const wchar_t* ACCENT_NAMES[6] = { L"Blue", L"Green", L"Amber", L"Red", L"Purple", L"Teal" };
struct Palette { COLORREF bg, surface, surface2, border, text, muted, input; };
static Palette Pal() {
  return g_set.theme == 1
    ? Palette{ RGB(236,236,236), RGB(245,245,245), RGB(255,255,255), RGB(185,185,185), RGB(27,27,27), RGB(95,95,95), RGB(255,255,255) }
    : Palette{ RGB(20,21,23), RGB(29,30,33), RGB(36,37,41), RGB(58,59,65), RGB(233,233,234), RGB(156,157,164), RGB(23,24,26) };
}
static COLORREF Accent() { return ACCENTS[g_set.accent % 6]; }
static std::wstring DataDir() {
  wchar_t buf[MAX_PATH]; DWORD n = GetEnvironmentVariable(L"LOCALAPPDATA", buf, MAX_PATH);
  std::wstring dir = n ? std::wstring(buf) + L"\\Heltava" : L".";
  CreateDirectory(dir.c_str(), nullptr);
  return dir;
}
static void SaveSettings() {
  std::ofstream f(WideToUtf8(DataDir() + L"\\settings.txt"), std::ios::binary);
  f << "setupDone=" << (g_set.setupDone ? 1 : 0) << "\ntheme=" << g_set.theme << "\naccent=" << g_set.accent
    << "\nsearch=" << g_set.search << "\nstartPage=" << g_set.startPage << "\nrestore=" << (g_set.restore ? 1 : 0) << "\n";
}
static void LoadSettings() {
  std::ifstream f(WideToUtf8(DataDir() + L"\\settings.txt"), std::ios::binary);
  if (!f) return;
  std::string line;
  auto geti = [](const std::string& s, int dflt) { try { return std::stoi(s); } catch (...) { return dflt; } };
  while (std::getline(f, line)) {
    size_t eq = line.find('='); if (eq == std::string::npos) continue;
    std::string k = line.substr(0, eq); int v = geti(line.substr(eq + 1), 0);
    if (k == "setupDone") g_set.setupDone = v != 0;
    else if (k == "theme") g_set.theme = v == 1 ? 1 : 0;
    else if (k == "accent") g_set.accent = v >= 0 && v < 6 ? v : 0;
    else if (k == "search") g_set.search = v >= 0 && v < 4 ? v : 0;
    else if (k == "startPage") g_set.startPage = v == 1 ? 1 : 0;
    else if (k == "restore") g_set.restore = v != 0;
  }
}
static void SaveSession() {
  std::ofstream f(WideToUtf8(DataDir() + L"\\session.txt"), std::ios::binary);
  for (auto& t : g_tabList) if (t.idx >= 0 && t.idx < (int)t.hist.size()) f << WideToUtf8(t.hist[t.idx].url) << "\n";
}
static std::vector<std::wstring> LoadSession() {
  std::vector<std::wstring> urls;
  std::ifstream f(WideToUtf8(DataDir() + L"\\session.txt"), std::ios::binary);
  std::string line;
  while (std::getline(f, line)) { if (!line.empty() && line.back() == '\r') line.pop_back(); if (!line.empty()) urls.push_back(Utf8ToWide(line)); }
  return urls;
}
static int g_fetchSeq = 0;
enum View { VIEW_HOME, VIEW_TEXT, VIEW_SEARCH, VIEW_WEB, VIEW_NEWS };
static View g_view = VIEW_HOME;
#ifdef HELTAVA_WEBVIEW2
static ICoreWebView2Controller* g_wvCtl = nullptr;
static ICoreWebView2* g_wv = nullptr;
#endif
static bool g_wvReady = false;

// Pins (persisted in %LOCALAPPDATA%\Heltava\pins.txt, title<TAB>url per line)
struct Pin { std::wstring title, url; };
static std::vector<Pin> g_pins;
static std::vector<HWND> g_tileBtns, g_tileDelBtns;

enum { ID_TABS = 100, ID_NEW = 110, ID_CLOSE = 115, ID_BACK = 111, ID_FWD = 112, ID_RELOAD = 113, ID_HOME = 114, ID_PINBTN = 116, ID_ADDR = 120, ID_GO = 121, ID_CONTENT = 130, ID_STATUS = 140, ID_HOME_SEARCH = 150, ID_HOME_GO = 151, ID_RESULTS = 160, ID_SNIPPET = 161 };
enum { IDM_NEW_TAB = 2001, IDM_CLOSE_TAB = 2002, IDM_FOCUS_ADDR = 2003, IDM_PIN = 2004 };
enum { ID_DOTS = 180 };
enum { IDM_MENU_NEWTAB = 2010, IDM_MENU_NEWS = 2011, IDM_MENU_MAPS = 2012, IDM_MENU_EXTENSIONS = 2013, IDM_MENU_SETTINGS = 2014, IDM_MENU_ABOUT = 2015 };
enum { ID_TILE_BASE = 400, ID_TILEDEL_BASE = 500 };
static const int TABSTRIP_H = 34;
enum { ID_SETUP = 170 };
static const UINT WM_FETCH_DONE = WM_APP + 1;
struct FetchResult { int seq; int tabPos; std::wstring url, title, text; bool isSearch = false; bool isNews = false; std::vector<SearchResult> results; std::wstring source; };

static std::wstring Utf8ToWide(const std::string& s) {
  if (s.empty()) return L"";
  int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
  if (n <= 0) { n = MultiByteToWideChar(CP_ACP, 0, s.data(), (int)s.size(), nullptr, 0); std::wstring w(n, L'\0'); MultiByteToWideChar(CP_ACP, 0, s.data(), (int)s.size(), &w[0], n); return w; }
  std::wstring w(n, L'\0'); MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), &w[0], n); return w;
}
static std::string WideToUtf8(const std::wstring& w) {
  if (w.empty()) return "";
  int n = WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string s(n, '\0'); WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), &s[0], n, nullptr, nullptr); return s;
}
static std::wstring Lower(std::wstring s) { for (auto& c : s) c = towlower(c); return s; }
static bool StartsWithI(const std::wstring& s, const wchar_t* p) { return Lower(s).rfind(Lower(p), 0) == 0; }
static std::wstring GetText(HWND h) { wchar_t buf[4096]; GetWindowText(h, buf, 4096); return buf; }
static std::wstring HostOf(const std::wstring& url) {
  std::wstring u = url; size_t s = u.find(L"://"); if (s != std::wstring::npos) u = u.substr(s + 3);
  size_t e = u.find_first_of(L"/?#"); return e == std::wstring::npos ? u : u.substr(0, e);
}
static std::wstring UrlEncode(const std::wstring& input) {
  std::string utf8 = WideToUtf8(input), enc;
  for (unsigned char ch : utf8) {
    if (isalnum(ch) || ch == '-' || ch == '_' || ch == '.' || ch == '~') enc += (char)ch;
    else if (ch == ' ') enc += '+';
    else { char buf[4]; snprintf(buf, sizeof(buf), "%%%02X", ch); enc += buf; }
  }
  return Utf8ToWide(enc);
}
static std::wstring UrlDecode(const std::wstring& input) {
  std::string bytes;
  for (size_t i = 0; i < input.size(); i++) {
    if (input[i] == L'%' && i + 2 < input.size()) {
      auto hex = [](wchar_t c) -> int { if (c >= L'0' && c <= L'9') return c - L'0'; if (c >= L'a' && c <= L'f') return c - L'a' + 10; if (c >= L'A' && c <= L'F') return c - L'A' + 10; return -1; };
      int hi = hex(input[i + 1]), lo = hex(input[i + 2]);
      if (hi >= 0 && lo >= 0) { bytes += (char)(hi * 16 + lo); i += 2; continue; }
    }
    if (input[i] == L'+') { bytes += ' '; continue; }
    bytes += WideToUtf8(std::wstring(1, input[i]));
  }
  return Utf8ToWide(bytes);
}
static std::wstring DecodeEntities(std::wstring s) {
  std::wstring out; out.reserve(s.size());
  for (size_t i = 0; i < s.size(); i++) {
    if (s[i] == L'&') {
      size_t semi = s.find(L';', i);
      if (semi != std::wstring::npos && semi - i < 10) {
        std::wstring e = s.substr(i + 1, semi - i - 1);
        if (e == L"amp") { out += L'&'; i = semi; continue; }
        if (e == L"lt") { out += L'<'; i = semi; continue; }
        if (e == L"gt") { out += L'>'; i = semi; continue; }
        if (e == L"quot") { out += L'"'; i = semi; continue; }
        if (e == L"nbsp") { out += L' '; i = semi; continue; }
        if (!e.empty() && e[0] == L'#') { try { out += (wchar_t)std::stoi(e.substr(1)); i = semi; continue; } catch (...) {} }
      }
    }
    out += s[i];
  }
  return out;
}
static std::wstring StripTags(const std::wstring& s) {
  std::wstring out; bool inTag = false;
  for (wchar_t c : s) { if (c == L'<') inTag = true; else if (c == L'>') inTag = false; else if (!inTag) out += c; }
  out = DecodeEntities(out);
  std::wstring clean; bool sp = false;
  for (wchar_t c : out) { if (c == L' ' || c == L'\t' || c == L'\r' || c == L'\n') { if (!sp) clean += L' '; sp = true; } else { clean += c; sp = false; } }
  size_t a = clean.find_first_not_of(L' '); size_t b = clean.find_last_not_of(L' ');
  return a == std::wstring::npos ? L"" : clean.substr(a, b - a + 1);
}
// Very small readable-text extractor (reader-style; not an HTML engine).
static void HtmlToText(const std::wstring& html, std::wstring& title, std::wstring& text) {
  std::wstring low = Lower(html);
  size_t t1 = low.find(L"<title>");
  if (t1 != std::wstring::npos) { size_t t2 = low.find(L"</title>", t1); if (t2 != std::wstring::npos) title = DecodeEntities(html.substr(t1 + 7, t2 - t1 - 7)); }
  std::wstring out; bool inTag = false, inSkip = false;
  for (size_t i = 0; i < html.size(); i++) {
    if (!inTag && html[i] == L'<') {
      std::wstring tag = Lower(html.substr(i, 10));
      if (tag.rfind(L"<script", 0) == 0 || tag.rfind(L"<style", 0) == 0) inSkip = true;
      if (tag.rfind(L"</script", 0) == 0 || tag.rfind(L"</style", 0) == 0) inSkip = false;
      if (tag.rfind(L"<br", 0) == 0 || tag.rfind(L"<p", 0) == 0 || tag.rfind(L"<div", 0) == 0 || tag.rfind(L"<li", 0) == 0 || tag.rfind(L"<h", 0) == 0 || tag.rfind(L"<tr", 0) == 0) out += L"\r\n";
      inTag = true; continue;
    }
    if (inTag) { if (html[i] == L'>') inTag = false; continue; }
    if (!inSkip) out += html[i];
  }
  out = DecodeEntities(out);
  std::wstring clean; bool lastBlank = true;
  for (size_t i = 0; i < out.size();) {
    size_t eol = out.find_first_of(L"\r\n", i); if (eol == std::wstring::npos) eol = out.size();
    std::wstring line = out.substr(i, eol - i);
    size_t a = line.find_first_not_of(L" \t"); size_t b = line.find_last_not_of(L" \t");
    line = (a == std::wstring::npos) ? L"" : line.substr(a, b - a + 1);
    if (!line.empty()) { clean += line + L"\r\n"; lastBlank = false; }
    else if (!lastBlank) { clean += L"\r\n"; lastBlank = true; }
    i = eol + 1;
    if (clean.size() > 200000) break;
  }
  text = clean;
}
static bool FetchRaw(const std::wstring& url, std::wstring& bodyOut, std::wstring& err) {
  URL_COMPONENTS uc{}; uc.dwStructSize = sizeof(uc);
  std::vector<wchar_t> host(256), path(8192);
  uc.lpszHostName = host.data(); uc.dwHostNameLength = (DWORD)host.size();
  uc.lpszUrlPath = path.data(); uc.dwUrlPathLength = (DWORD)path.size();
  uc.lpszExtraInfo = nullptr;
  if (!WinHttpCrackUrl(url.c_str(), 0, 0, &uc)) { err = L"Invalid URL"; return false; }
  // WinHttpCrackUrl splits path/extra info; recombine for query support.
  std::wstring fullPath = url;
  size_t schemeEnd = fullPath.find(L"://");
  size_t pathStart = schemeEnd == std::wstring::npos ? std::wstring::npos : fullPath.find(L'/', schemeEnd + 3);
  std::wstring urlpath = pathStart == std::wstring::npos ? L"/" : fullPath.substr(pathStart);
  HINTERNET session = WinHttpOpen(L"Heltava/1.5 (Native Preview)", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, nullptr, nullptr, 0);
  if (!session) { err = L"WinHTTP unavailable"; return false; }
  std::wstring hostname(host.data(), uc.dwHostNameLength);
  HINTERNET conn = WinHttpConnect(session, hostname.c_str(), uc.nPort, 0);
  HINTERNET req = conn ? WinHttpOpenRequest(conn, L"GET", urlpath.c_str(), nullptr, nullptr, nullptr,
      uc.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0) : nullptr;
  bool ok = false;
  if (req && WinHttpSendRequest(req, nullptr, 0, nullptr, 0, 0, 0) && WinHttpReceiveResponse(req, nullptr)) {
    std::string body;
    for (;;) { DWORD avail = 0; if (!WinHttpQueryDataAvailable(req, &avail) || avail == 0) break;
      std::string chunk(avail, '\0'); DWORD read = 0; if (!WinHttpReadData(req, &chunk[0], (DWORD)chunk.size(), &read)) break; chunk.resize(read); body += chunk; if (body.size() > 8000000) break; }
    bodyOut = Utf8ToWide(body); ok = true;
  } else err = L"Could not load " + url;
  if (req) WinHttpCloseHandle(req); if (conn) WinHttpCloseHandle(conn); WinHttpCloseHandle(session);
  return ok;
}
static bool FetchUrl(const std::wstring& url, std::wstring& title, std::wstring& text, std::wstring& err) {
  std::wstring wide;
  if (!FetchRaw(url, wide, err)) return false;
  if (Lower(wide).find(L"<html") != std::wstring::npos || Lower(wide).find(L"<!doctype") != std::wstring::npos) HtmlToText(wide, title, text);
  else { title = url; text = wide; }
  return true;
}
// ---- Search ------------------------------------------------------------
static bool JsonParseString(const std::wstring& json, size_t& pos, std::wstring& out) {
  if (pos >= json.size() || json[pos] != L'"') return false;
  pos++; out.clear();
  while (pos < json.size()) {
    wchar_t c = json[pos++];
    if (c == L'"') return true;
    if (c == L'\\' && pos < json.size()) {
      wchar_t e = json[pos++];
      switch (e) {
        case L'n': out += L'\n'; break; case L't': out += L'\t'; break; case L'r': out += L'\r'; break;
        case L'u': if (pos + 4 <= json.size()) { try { int cp = std::stoi(json.substr(pos, 4), nullptr, 16); out += (cp < 0x80) ? (wchar_t)cp : L'?'; } catch (...) {} pos += 4; } break;
        default: out += e; break;
      }
    } else out += c;
  }
  return false;
}
static bool JsonField(const std::wstring& json, size_t from, const wchar_t* key, std::wstring& out, size_t& after) {
  std::wstring pat = std::wstring(L"\"") + key + L"\"";
  size_t k = json.find(pat, from); if (k == std::wstring::npos) return false;
  size_t colon = json.find(L':', k + pat.size()); if (colon == std::wstring::npos) return false;
  size_t q = json.find(L'"', colon); if (q == std::wstring::npos) return false;
  after = q; return JsonParseString(json, after, out);
}
// Heltava Engine backend JSON: { "results": [ { "title","url","snippet", ... } ] }
static std::vector<SearchResult> ParseEngineJson(const std::wstring& json) {
  std::vector<SearchResult> out; size_t pos = 0; size_t dummy = 0; std::wstring t, u, s;
  while (JsonField(json, pos, L"title", t, pos)) {
    if (!JsonField(json, pos, L"url", u, pos)) break;
    s = L""; JsonField(json, pos, L"snippet", s, dummy);
    if (!t.empty() && (StartsWithI(u, L"https://") || StartsWithI(u, L"http://"))) out.push_back({ t, u, s });
    if (out.size() >= 15) break;
  }
  return out;
}
static std::vector<SearchResult> ParseDDG(const std::wstring& html) {
  std::vector<SearchResult> out; size_t pos = 0;
  while ((pos = html.find(L"result__a", pos)) != std::wstring::npos) {
    size_t tagStart = html.rfind(L"<a", pos); size_t tagEnd = html.find(L">", pos);
    if (tagStart == std::wstring::npos || tagEnd == std::wstring::npos) break;
    std::wstring tag = html.substr(tagStart, tagEnd - tagStart);
    size_t h = tag.find(L"href=\""); if (h == std::wstring::npos) { pos = tagEnd; continue; }
    size_t he = tag.find(L'"', h + 6); std::wstring href = DecodeEntities(tag.substr(h + 6, he - h - 6));
    size_t closeA = html.find(L"</a>", tagEnd);
    std::wstring title = StripTags(html.substr(tagEnd + 1, closeA - tagEnd - 1));
    std::wstring snippet;
    size_t sn = html.find(L"result__snippet", tagEnd);
    if (sn != std::wstring::npos && sn - tagEnd < 3000) { size_t snEnd = html.find(L">", sn); size_t snClose = html.find(L"</a>", snEnd); if (snEnd != std::wstring::npos && snClose != std::wstring::npos) snippet = StripTags(html.substr(snEnd + 1, snClose - snEnd - 1)); }
    std::wstring url = href;
    size_t uddg = href.find(L"uddg=");
    if (uddg != std::wstring::npos) { size_t amp = href.find(L'&', uddg); url = UrlDecode(href.substr(uddg + 5, amp == std::wstring::npos ? std::wstring::npos : amp - uddg - 5)); }
    else if (url.rfind(L"//", 0) == 0) url = L"https:" + url;
    if (!title.empty() && (StartsWithI(url, L"https://") || StartsWithI(url, L"http://"))) out.push_back({ title, url, snippet });
    pos = tagEnd;
    if (out.size() >= 15) break;
  }
  return out;
}
static void FetchSearch(FetchResult* result, const std::wstring& query) {
  std::wstring raw, err;
  std::wstring engineUrl = L"http://127.0.0.1:8788/v1/search?q=" + UrlEncode(query) + L"&limit=10";
  bool engineResponded = false;
  if (FetchRaw(engineUrl, raw, err) && raw.find(L"\"results\"") != std::wstring::npos) {
    engineResponded = true;
    result->results = ParseEngineJson(raw);
    result->source = L"Heltava Engine (local dev server :8788)";
  }
  if (engineResponded) {
    result->isSearch = !result->results.empty();
    if (!result->isSearch) result->text = L"Heltava Engine found no results for \u201C" + query + L"\u201D.\r\n\r\nThe local dev index is small (seed corpus). Start the backend from the repo with:\r\n  node search/backend/server.mjs\r\nor try different keywords.";
    return;
  }
  std::wstring ddg = L"https://duckduckgo.com/html/?q=" + UrlEncode(query);
  if (FetchRaw(ddg, raw, err)) {
    result->results = ParseDDG(raw);
    result->source = L"DuckDuckGo HTML (fallback \u2014 Heltava Engine server not detected on :8788)";
  }
  result->isSearch = !result->results.empty();
  if (!result->isSearch) result->text = L"No results could be loaded for \u201C" + query + L"\u201D.\r\n\r\nCheck your connection. For Heltava Engine results, run the dev backend:\r\n  node search/backend/server.mjs   (repo folder search/backend)";
}
// ---- Pins persistence ----------------------------------------------------
static std::wstring PinsPath() { return DataDir() + L"\\pins.txt"; }
static void SavePins() {
  std::ofstream f(WideToUtf8(PinsPath()), std::ios::binary);
  for (auto& pin : g_pins) f << WideToUtf8(pin.title) << "\t" << WideToUtf8(pin.url) << "\n";
}
static void LoadPins() {
  std::ifstream f(WideToUtf8(PinsPath()), std::ios::binary);
  if (f) {
    std::string all((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
    std::wstring wide = Utf8ToWide(all); size_t pos = 0;
    while (pos < wide.size()) {
      size_t eol = wide.find(L'\n', pos); if (eol == std::wstring::npos) eol = wide.size();
      std::wstring line = wide.substr(pos, eol - pos); pos = eol + 1;
      if (!line.empty() && line.back() == L'\r') line.pop_back();
      size_t tab = line.find(L'\t'); if (tab == std::wstring::npos) continue;
      g_pins.push_back({ line.substr(0, tab), line.substr(tab + 1) });
    }
  }
  if (g_pins.empty()) {
    g_pins = { { L"Example Domain", L"https://example.org" }, { L"Wikipedia", L"https://en.wikipedia.org" }, { L"MDN Web Docs", L"https://developer.mozilla.org" },
               { L"GitHub", L"https://github.com" }, { L"OpenStreetMap", L"https://www.openstreetmap.org" }, { L"Project Gutenberg", L"https://www.gutenberg.org" } };
    SavePins();
  }
}
// ---- UI state --------------------------------------------------------------
static const UINT WM_TAB_ACTIVATE = WM_APP + 2;
static const UINT WM_TAB_CLOSE = WM_APP + 3;
static int CurrentTab() { return g_tabList.empty() ? -1 : (g_activeTab < (int)g_tabList.size() ? g_activeTab : (int)g_tabList.size() - 1); }
static Entry* CurrentEntry() {
  int pos = CurrentTab(); if (pos < 0 || pos >= (int)g_tabList.size()) return nullptr;
  Tab& tab = g_tabList[pos]; if (tab.idx < 0 || tab.idx >= (int)tab.hist.size()) return nullptr;
  return &tab.hist[tab.idx];
}
static void SetTabTitle(int pos, const std::wstring& title) {
  if (pos < 0 || pos >= (int)g_tabList.size()) return;
  g_tabList[pos].title = title.empty() ? L"New Tab" : title;
  if (g_tabs) InvalidateRect(g_tabs, nullptr, TRUE);
}
static void Layout(HWND hwnd);
static void ApplyView() {
  bool home = g_view == VIEW_HOME, text = g_view == VIEW_TEXT, search = g_view == VIEW_SEARCH || g_view == VIEW_NEWS;
  ShowWindow(g_content, text ? SW_SHOW : SW_HIDE);
  ShowWindow(g_results, search ? SW_SHOW : SW_HIDE);
  ShowWindow(g_snippet, search ? SW_SHOW : SW_HIDE);
#ifdef HELTAVA_WEBVIEW2
  if (g_wvCtl) g_wvCtl->put_IsVisible(g_view == VIEW_WEB);
#endif
  HWND homeCtrls[] = { g_homeTitle, g_homeTag, g_homeSearch, g_homeGo, g_homePinsLabel, g_homeHint };
  for (HWND h : homeCtrls) if (h) ShowWindow(h, home ? SW_SHOW : SW_HIDE);
  for (HWND h : g_tileBtns) ShowWindow(h, home ? SW_SHOW : SW_HIDE);
  for (HWND h : g_tileDelBtns) ShowWindow(h, home ? SW_SHOW : SW_HIDE);
}
static void UpdateSnippet() {
  Entry* e = CurrentEntry(); if (!e || !(e->isSearch || e->isNews)) return;
  LRESULT sel = SendMessage(g_results, LB_GETCURSEL, 0, 0);
  if (sel < 0 || sel >= (LRESULT)e->results.size()) { SetWindowText(g_snippet, L""); return; }
  const SearchResult& r = e->results[sel];
  SetWindowText(g_snippet, (r.url + L"\r\n\r\n" + r.snippet + L"\r\n\r\nDouble-click (or press Enter) to open.").c_str());
}
static void ShowEntry() {
  Entry* e = CurrentEntry(); if (!e) return;
  bool webUrl = StartsWithI(e->url, L"http://") || StartsWithI(e->url, L"https://");
  g_view = e->url == L"about:home" ? VIEW_HOME : (e->isNews ? VIEW_NEWS : (e->isSearch ? VIEW_SEARCH : (webUrl && g_wvReady ? VIEW_WEB : VIEW_TEXT)));
  if (g_view == VIEW_TEXT) SetWindowText(g_content, e->text.c_str());
#ifdef HELTAVA_WEBVIEW2
  if (g_view == VIEW_WEB && g_wv) {
    LPWSTR cur = nullptr;
    if (SUCCEEDED(g_wv->get_Source(&cur)) && cur) { std::wstring curUrl = cur; CoTaskMemFree(cur); if (curUrl != e->url) g_wv->Navigate(e->url.c_str()); }
    else g_wv->Navigate(e->url.c_str());
  }
#endif
  if (g_view == VIEW_SEARCH || g_view == VIEW_NEWS) {
    SendMessage(g_results, LB_RESETCONTENT, 0, 0);
    for (auto& r : e->results) SendMessage(g_results, LB_ADDSTRING, 0, (LPARAM)(r.title + L"  \u2014  " + HostOf(r.url)).c_str());
    if (!e->results.empty()) SendMessage(g_results, LB_SETCURSEL, 0, 0);
    UpdateSnippet();
  }
  std::wstring addrText = e->url;
  if (e->url == L"about:home") addrText = L"";
  else if (e->isSearch) { size_t q = e->url.find(L"q="); addrText = q == std::wstring::npos ? e->url : UrlDecode(e->url.substr(q + 2)); }
  SetWindowText(g_addr, addrText.c_str());
  if (g_view == VIEW_HOME) SetWindowText(g_status, (L"Heltava Home \u00B7 " + std::to_wstring(g_pins.size()) + L" pinned \u00B7 Native Preview (text rendering; Gecko build renders fully)").c_str());
  else if (g_view == VIEW_SEARCH) SetWindowText(g_status, (L"Heltava Search \u00B7 " + std::to_wstring(e->results.size()) + L" results \u00B7 " + e->source).c_str());
  else SetWindowText(g_status, (e->url + L"  \u00B7  Heltava Native Preview (text rendering; Gecko build renders fully)").c_str());
  int pos = CurrentTab();
  Tab& tab = g_tabList[pos];
  EnableWindow(g_back, tab.idx > 0); EnableWindow(g_fwd, tab.idx + 1 < (int)tab.hist.size());
  SetTabTitle(pos, e->title.empty() ? e->url : e->title);
  ApplyView(); Layout(g_main);
}
static void PushEntry(int pos, const Entry& e) {
  if (pos < 0 || pos >= (int)g_tabList.size()) return;
  Tab& tab = g_tabList[pos];
  tab.hist.resize(tab.idx + 1); tab.hist.push_back(e); tab.idx++;
  if (pos == CurrentTab()) ShowEntry();
}
static void DoSearch(const std::wstring& query, int tabPos) {
  if (g_set.search != 0) { // user picked a web search provider in setup
    static const wchar_t* bases[4] = { L"", L"https://duckduckgo.com/html/?q=", L"https://www.bing.com/search?q=", L"https://www.google.com/search?q=" };
    static const wchar_t* names[4] = { L"", L"DuckDuckGo", L"Bing", L"Google" };
    std::wstring url = std::wstring(bases[g_set.search]) + UrlEncode(query);
    SetWindowText(g_status, (L"Searching " + std::wstring(names[g_set.search]) + L" for \u201C" + query + L"\u201D\u2026").c_str());
    auto* result = new FetchResult{ ++g_fetchSeq, tabPos, url, query + L" \u2014 " + names[g_set.search], L"" };
    std::thread([result]() {
      std::wstring title, text, err;
      if (FetchUrl(result->url, title, text, err)) { result->title = title.empty() ? result->url : title; result->text = text; }
      else result->text = L"Could not load search results.\r\n\r\n" + err;
      PostMessage(g_main, WM_FETCH_DONE, 0, (LPARAM)result);
    }).detach();
    return;
  }
  SetWindowText(g_status, (L"Searching Heltava Engine for \u201C" + query + L"\u201D\u2026").c_str());
  auto* result = new FetchResult{ ++g_fetchSeq, tabPos, L"heltava://search?q=" + UrlEncode(query), query + L" \u2014 Heltava Search", L"", false, false, {}, L"" };
  std::thread([result, query]() { FetchSearch(result, query); PostMessage(g_main, WM_FETCH_DONE, 0, (LPARAM)result); }).detach();
}
static std::vector<SearchResult> ParseRss(const std::wstring& xml, const std::wstring& source) {
  std::vector<SearchResult> out;
  size_t pos = 0;
  auto field = [&](const std::wstring& block, const wchar_t* tag) -> std::wstring {
    std::wstring open = std::wstring(L"<") + tag, close = std::wstring(L"</") + tag + L">";
    size_t a = block.find(open); if (a == std::wstring::npos) return L"";
    a = block.find(L">", a); if (a == std::wstring::npos) return L"";
    size_t b = block.find(close, a); if (b == std::wstring::npos) return L"";
    std::wstring v = block.substr(a + 1, b - a - 1);
    size_t c; while ((c = v.find(L"<![CDATA[")) != std::wstring::npos) v.erase(c, 9);
    while ((c = v.find(L"]]>")) != std::wstring::npos) v.erase(c, 3);
    return StripTags(v);
  };
  while (out.size() < 14) {
    size_t i = xml.find(L"<item", pos); if (i == std::wstring::npos) break;
    size_t e = xml.find(L"</item>", i); if (e == std::wstring::npos) break;
    std::wstring block = xml.substr(i, e - i);
    SearchResult r; r.title = field(block, L"title"); r.url = field(block, L"link"); r.snippet = field(block, L"description");
    if (!r.title.empty() && StartsWithI(r.url, L"http")) { r.title = source + L" \u2014 " + r.title; out.push_back(r); }
    pos = e + 7;
  }
  return out;
}
static void FetchNews(FetchResult* result) {
  static const std::pair<const wchar_t*, const wchar_t*> FEEDS[] = {
    { L"BBC World", L"http://feeds.bbci.co.uk/news/world/rss.xml" },
    { L"BBC Technology", L"http://feeds.bbci.co.uk/news/technology/rss.xml" },
    { L"The Guardian", L"https://www.theguardian.com/world/rss" },
    { L"NPR", L"https://feeds.npr.org/1001/rss.xml" },
    { L"Al Jazeera", L"https://www.aljazeera.com/xml/rss/all.xml" },
  };
  for (auto& feed : FEEDS) {
    std::wstring raw, err;
    if (FetchRaw(feed.second, raw, err)) {
      auto items = ParseRss(raw, feed.first);
      result->results.insert(result->results.end(), items.begin(), items.end());
    }
  }
  result->isNews = !result->results.empty();
  result->source = L"BBC, The Guardian, NPR, Al Jazeera (RSS)";
  if (!result->isNews) result->text = L"Could not load any news feeds.\r\n\r\nCheck your connection and reload (the reload button).";
}
static void DoNews(int tabPos) {
  SetWindowText(g_status, L"Loading the latest news\u2026");
  auto* result = new FetchResult{ ++g_fetchSeq, tabPos, L"heltava://news", L"News", L"" };
  std::thread([result]() { FetchNews(result); PostMessage(g_main, WM_FETCH_DONE, 0, (LPARAM)result); }).detach();
}
static void Navigate(const std::wstring& rawInput) {
  std::wstring input = rawInput;
  size_t a = input.find_first_not_of(L" \t"); if (a == std::wstring::npos) return;
  input = input.substr(a, input.find_last_not_of(L" \t") - a + 1);
  int pos = CurrentTab(); if (pos < 0) return;
  if (input == L"about:home" || input == L"heltava://home") { PushEntry(pos, { L"about:home", L"Heltava Home", L"" }); return; }
  if (StartsWithI(input, L"heltava://search")) { size_t q = input.find(L"q="); DoSearch(q == std::wstring::npos ? L"" : UrlDecode(input.substr(q + 2)), pos); return; }
  if (input == L"heltava://news") { DoNews(pos); return; }
  if (input == L"heltava://maps") { Navigate(L"https://www.openstreetmap.org/"); return; }
  if (input == L"heltava://extensions") {
    PushEntry(pos, { L"heltava://extensions", L"Extensions", L"Extensions in Heltava\r\n====================\r\n\r\nHeltava's extension format is .helx: a package that can customize the browser (themes, accent colours, tab UI, toolbar buttons, home shortcuts) with NO code execution - it is data the browser applies.\r\n\r\n- Midnight Neon: a sample theme pack restyles the whole shell.\r\n- Extension JavaScript never runs in this preview; the code-execution runtime ships with the Gecko build (about:heltava-extensions).\r\n\r\nIn this Windows preview, extensions are managed in the browser shell build (Extension Manager). Open Settings (the gear, or the three-dots menu) to change theme, accent, search engine and start page." });
    return;
  }
  if (input == L"heltava://about") {
    PushEntry(pos, { L"heltava://about", L"About Heltava", L"About Heltava\r\n==============\r\n\r\nHeltava Browser - your browser, your experience.\r\n\r\nWindows preview app: pages render with Microsoft Edge WebView2 (preview engine) when available, with a readable-text fallback. The production browser is the Gecko build in development (engine/gecko) - WebView2 is never the shipped engine.\r\n\r\nIncludes: custom tab UI, first-run setup, Heltava Home with pins, Heltava Engine search, News (BBC, The Guardian, NPR, Al Jazeera), Maps (OpenStreetMap), .helx customization in the shell build." });
    return;
  }
  if (StartsWithI(input, L"http://") || StartsWithI(input, L"https://")) {
    if (g_wvReady) { PushEntry(pos, { input, input, L"" }); return; }
    SetWindowText(g_status, (L"Loading " + input + L"\u2026").c_str());
    auto* result = new FetchResult{ ++g_fetchSeq, pos, input, L"", L"" };
    std::thread([result]() {
      std::wstring title, text, err;
      if (FetchUrl(result->url, title, text, err)) { result->title = title.empty() ? result->url : title; result->text = text; }
      else result->text = L"Could not load this page.\r\n\r\n" + err + L"\r\n\r\nCheck the address, your connection, and try again.";
      PostMessage(g_main, WM_FETCH_DONE, 0, (LPARAM)result);
    }).detach();
    return;
  }
  if (input.find(L'.') != std::wstring::npos && input.find(L' ') == std::wstring::npos) { Navigate(L"https://" + input); return; }
  DoSearch(input, pos);
}
static void OpenSelectedResult() {
  Entry* e = CurrentEntry(); if (!e || !(e->isSearch || e->isNews)) return;
  LRESULT sel = SendMessage(g_results, LB_GETCURSEL, 0, 0);
  if (sel >= 0 && sel < (LRESULT)e->results.size()) Navigate(e->results[sel].url);
}
static void RebuildTiles();
static void PinCurrent() {
  Entry* e = CurrentEntry();
  if (!e || !(StartsWithI(e->url, L"https://") || StartsWithI(e->url, L"http://"))) { SetWindowText(g_status, L"Open a web page first, then Pin it (Ctrl+D)."); return; }
  for (auto& pin : g_pins) if (pin.url == e->url) { SetWindowText(g_status, L"Already pinned."); return; }
  g_pins.push_back({ e->title.empty() ? HostOf(e->url) : e->title, e->url });
  SavePins(); RebuildTiles();
  SetWindowText(g_status, (L"Pinned: " + g_pins.back().title).c_str());
}
static void ShowEntry();
static void NewTab(const std::wstring& url = L"about:home") {
  g_tabList.push_back(Tab());
  int pos = (int)g_tabList.size() - 1;
  g_activeTab = pos;
  if (g_tabs) InvalidateRect(g_tabs, nullptr, TRUE);
  if (url == L"about:blank") { PushEntry(pos, { L"about:blank", L"Blank Page", L"" }); return; }
  Navigate(url);
}
static void CloseTabAt(int pos) {
  if (pos < 0 || pos >= (int)g_tabList.size()) return;
  g_tabList.erase(g_tabList.begin() + pos);
  if (g_tabList.empty()) { NewTab(L"about:home"); return; }
  if (g_activeTab > pos) g_activeTab--;
  if (g_activeTab >= (int)g_tabList.size()) g_activeTab = (int)g_tabList.size() - 1;
  if (g_tabs) InvalidateRect(g_tabs, nullptr, TRUE);
  ShowEntry();
}
static void StartTabs() {
  if (g_set.restore) {
    auto urls = LoadSession();
    if (!urls.empty()) { for (auto& u : urls) NewTab(u); return; }
  }
  NewTab(g_set.startPage == 1 ? L"about:blank" : L"about:home");
}
static LRESULT CALLBACK EditEnterSubclass(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp, UINT_PTR, DWORD_PTR) {
  if (msg == WM_KEYDOWN && wp == VK_RETURN) { Navigate(GetText(hwnd)); return 0; }
  return DefSubclassProc(hwnd, msg, wp, lp);
}
static LRESULT CALLBACK ResultsSubclass(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp, UINT_PTR, DWORD_PTR) {
  if (msg == WM_KEYDOWN && wp == VK_RETURN) { OpenSelectedResult(); return 0; }
  return DefSubclassProc(hwnd, msg, wp, lp);
}
static HWND MakeButton(HWND parent, int id, const wchar_t* text) {
  HWND h = CreateWindow(L"BUTTON", text, WS_CHILD | WS_VISIBLE | BS_FLAT, 0, 0, 10, 10, parent, (HMENU)(INT_PTR)id, g_inst, nullptr);
  SendMessage(h, WM_SETFONT, (WPARAM)g_font, TRUE); return h;
}
static void RebuildTiles() {
  for (HWND h : g_tileBtns) DestroyWindow(h);
  for (HWND h : g_tileDelBtns) DestroyWindow(h);
  g_tileBtns.clear(); g_tileDelBtns.clear();
  for (size_t i = 0; i < g_pins.size(); i++) {
    HWND tile = CreateWindow(L"BUTTON", L"", WS_CHILD | WS_VISIBLE | BS_OWNERDRAW, 0, 0, 10, 10, g_main, (HMENU)(INT_PTR)(ID_TILE_BASE + i), g_inst, nullptr);
    HWND del = CreateWindow(L"BUTTON", L"\u00D7", WS_CHILD | WS_VISIBLE | BS_FLAT, 0, 0, 10, 10, g_main, (HMENU)(INT_PTR)(ID_TILEDEL_BASE + i), g_inst, nullptr);
    SendMessage(del, WM_SETFONT, (WPARAM)g_font, TRUE);
    g_tileBtns.push_back(tile); g_tileDelBtns.push_back(del);
  }
  ApplyView(); Layout(g_main);
}
static void Layout(HWND hwnd) {
  if (!hwnd) return;
  RECT r; GetClientRect(hwnd, &r); int w = r.right, h = r.bottom;
  MoveWindow(g_tabs, 0, 0, w - 44, TABSTRIP_H, TRUE);
  MoveWindow(GetDlgItem(hwnd, ID_SETUP), w - 40, 4, 36, 26, TRUE);
  int y = 38;
  MoveWindow(g_back, 4, y, 34, 26, TRUE); MoveWindow(g_fwd, 40, y, 34, 26, TRUE);
  MoveWindow(GetDlgItem(hwnd, ID_RELOAD), 76, y, 34, 26, TRUE); MoveWindow(GetDlgItem(hwnd, ID_HOME), 112, y, 34, 26, TRUE);
  MoveWindow(g_addr, 150, y + 1, w - 296, 24, TRUE); MoveWindow(GetDlgItem(hwnd, ID_GO), w - 144, y, 40, 26, TRUE); MoveWindow(GetDlgItem(hwnd, ID_PINBTN), w - 100, y, 48, 26, TRUE); MoveWindow(GetDlgItem(hwnd, ID_DOTS), w - 48, y, 44, 26, TRUE);
  int contentY = y + 32, contentH = h - contentY - 22;
  if (g_view == VIEW_HOME) {
    int colW = w >= 780 ? 720 : (w - 32 > 0 ? w - 32 : w);
    int x0 = (w - colW) / 2; if (x0 < 8) x0 = 8;
    MoveWindow(g_homeTitle, x0, contentY + 26, colW, 40, TRUE);
    MoveWindow(g_homeTag, x0, contentY + 70, colW, 20, TRUE);
    MoveWindow(g_homeSearch, x0, contentY + 104, colW - 100, 34, TRUE);
    MoveWindow(g_homeGo, x0 + colW - 92, contentY + 104, 92, 34, TRUE);
    MoveWindow(g_homePinsLabel, x0, contentY + 158, colW, 20, TRUE);
    int cols = colW >= 620 ? 3 : 2;
    int tileW = (colW - (cols - 1) * 10) / cols, tileH = 62, y0 = contentY + 186;
    for (size_t i = 0; i < g_tileBtns.size(); i++) {
      int tx = x0 + (int)(i % cols) * (tileW + 10), ty = y0 + (int)(i / cols) * (tileH + 10);
      MoveWindow(g_tileBtns[i], tx, ty, tileW, tileH, TRUE);
      MoveWindow(g_tileDelBtns[i], tx + tileW - 24, ty + 4, 20, 20, TRUE);
    }
    int rows = g_pins.empty() ? 0 : (int)((g_pins.size() + cols - 1) / cols);
    MoveWindow(g_homeHint, x0, y0 + rows * (tileH + 10) + 10, colW, 20, TRUE);
  } else if (g_view == VIEW_SEARCH || g_view == VIEW_NEWS) {
    MoveWindow(g_results, 0, contentY, w, contentH - 92, TRUE);
    MoveWindow(g_snippet, 0, contentY + contentH - 88, w, 88, TRUE);
  } else {
    MoveWindow(g_content, 0, contentY, w, contentH, TRUE);
  }
#ifdef HELTAVA_WEBVIEW2
  if (g_view == VIEW_WEB && g_wvCtl) { RECT wr{ 0, contentY, w, contentY + contentH }; g_wvCtl->put_Bounds(wr); }
#endif
  SendMessage(g_status, WM_SIZE, 0, 0);
}
/* ---------------- Custom tab strip (Heltava-styled, owner-drawn) ---------------- */
static int g_hoverTab = -1; static bool g_hoverClose = false, g_hoverPlus = false;
enum { IDS_THEME_DARK = 600, IDS_THEME_LIGHT = 601, IDS_ACCENT_BASE = 620, IDS_SEARCH_BASE = 640, IDS_START_HOME = 660, IDS_START_BLANK = 661, IDS_RESTORE = 670, IDS_START = 680, IDS_CANCEL = 681 };
static void TabStripLayout(int width, std::vector<RECT>& tabs, RECT& plus) {
  int n = g_tabList.empty() ? 1 : (int)g_tabList.size();
  int tw = (width - 52) / n; if (tw > 190) tw = 190; if (tw < 64) tw = 64;
  int x = 6; tabs.clear();
  for (int i = 0; i < (int)g_tabList.size(); i++) { tabs.push_back({ x, 5, x + tw, TABSTRIP_H - 1 }); x += tw + 2; }
  plus = { x + 2, 5, x + 30, TABSTRIP_H - 1 };
}
static void ApplyThemeVisual() {
  if (g_bgBrush) DeleteObject(g_bgBrush);
  if (g_editBrush) DeleteObject(g_editBrush);
  g_bgBrush = CreateSolidBrush(Pal().bg); g_editBrush = CreateSolidBrush(Pal().input);
  if (g_tabs) InvalidateRect(g_tabs, nullptr, TRUE);
  if (g_main) { InvalidateRect(g_main, nullptr, TRUE); Layout(g_main); }
}
static LRESULT CALLBACK TabStripProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
  switch (msg) {
  case WM_PAINT: {
    PAINTSTRUCT ps; HDC dc = BeginPaint(hwnd, &ps);
    RECT cr; GetClientRect(hwnd, &cr);
    HBRUSH bg = CreateSolidBrush(Pal().bg); FillRect(dc, &cr, bg); DeleteObject(bg);
    std::vector<RECT> tabs; RECT plus; TabStripLayout(cr.right, tabs, plus);
    SelectObject(dc, g_font); SetBkMode(dc, TRANSPARENT);
    for (int i = 0; i < (int)tabs.size(); i++) {
      RECT r = tabs[i]; bool active = i == g_activeTab, hover = i == g_hoverTab;
      HBRUSH fill = CreateSolidBrush(active ? Pal().surface2 : (hover ? Pal().surface2 : Pal().surface));
      FillRect(dc, &r, fill); DeleteObject(fill);
      HBRUSH br = CreateSolidBrush(Pal().border); FrameRect(dc, &r, br); DeleteObject(br);
      if (active) { RECT top = { r.left, r.top, r.right, r.top + 3 }; HBRUSH ac = CreateSolidBrush(Accent()); FillRect(dc, &top, ac); DeleteObject(ac); }
      RECT tr = r; tr.left += 10; tr.top += 2; tr.right -= (active || hover) ? 24 : 8;
      SetTextColor(dc, active ? Pal().text : Pal().muted);
      DrawText(dc, g_tabList[i].title.c_str(), -1, &tr, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
      if (active || (hover && g_hoverClose)) {
        RECT xr = { r.right - 20, r.top + 7, r.right - 4, r.bottom - 5 };
        if (active || g_hoverClose) { SetTextColor(dc, Pal().text); DrawText(dc, L"\u00D7", -1, &xr, DT_CENTER | DT_VCENTER | DT_SINGLELINE); }
      }
    }
    HBRUSH pf = CreateSolidBrush(g_hoverPlus ? Pal().surface2 : Pal().surface); FillRect(dc, &plus, pf); DeleteObject(pf);
    HBRUSH pb = CreateSolidBrush(Pal().border); FrameRect(dc, &plus, pb); DeleteObject(pb);
    SetTextColor(dc, Pal().text); DrawText(dc, L"+", -1, &plus, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    EndPaint(hwnd, &ps); return 0;
  }
  case WM_MOUSEMOVE: {
    RECT cr; GetClientRect(hwnd, &cr);
    std::vector<RECT> tabs; RECT plus; TabStripLayout(cr.right, tabs, plus);
    POINT pt = { (short)LOWORD(lp), (short)HIWORD(lp) };
    int ht = -1; bool hc = false;
    for (int i = 0; i < (int)tabs.size(); i++) if (PtInRect(&tabs[i], pt)) { ht = i; RECT xr = { tabs[i].right - 20, tabs[i].top + 7, tabs[i].right - 4, tabs[i].bottom - 5 }; hc = PtInRect(&xr, pt) != 0; }
    bool hp = PtInRect(&plus, pt) != 0;
    if (ht != g_hoverTab || hc != g_hoverClose || hp != g_hoverPlus) { g_hoverTab = ht; g_hoverClose = hc; g_hoverPlus = hp; InvalidateRect(hwnd, nullptr, TRUE); }
    TRACKMOUSEEVENT tme{ sizeof(tme), TME_LEAVE, hwnd, 0 }; TrackMouseEvent(&tme);
    return 0;
  }
  case WM_MOUSELEAVE: g_hoverTab = -1; g_hoverClose = false; g_hoverPlus = false; InvalidateRect(hwnd, nullptr, TRUE); return 0;
  case WM_LBUTTONDOWN: case WM_MBUTTONDOWN: {
    RECT cr; GetClientRect(hwnd, &cr);
    std::vector<RECT> tabs; RECT plus; TabStripLayout(cr.right, tabs, plus);
    POINT pt = { (short)LOWORD(lp), (short)HIWORD(lp) };
    HWND parent = GetParent(hwnd);
    if (msg == WM_LBUTTONDOWN && PtInRect(&plus, pt)) { SendMessage(parent, WM_COMMAND, ID_NEW, 0); return 0; }
    for (int i = 0; i < (int)tabs.size(); i++) if (PtInRect(&tabs[i], pt)) {
      RECT xr = { tabs[i].right - 20, tabs[i].top + 7, tabs[i].right - 4, tabs[i].bottom - 5 };
      if (msg == WM_MBUTTONDOWN || (msg == WM_LBUTTONDOWN && PtInRect(&xr, pt))) PostMessage(parent, WM_TAB_CLOSE, i, 0);
      else PostMessage(parent, WM_TAB_ACTIVATE, i, 0);
      return 0;
    }
    return 0;
  }
  }
  return DefWindowProc(hwnd, msg, wp, lp);
}
/* ---------------- First-run setup (choose everything) ---------------- */
static Settings g_setupDraft; static bool g_setupFirstRun = false; static HWND g_setupWin = nullptr;
static LRESULT CALLBACK SetupProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
  switch (msg) {
  case WM_CREATE: {
    g_setupWin = hwnd;
    auto stat = [&](const wchar_t* txt, int x, int y, int w, HFONT f = nullptr) { HWND h = CreateWindow(L"STATIC", txt, WS_CHILD | WS_VISIBLE, x, y, w, 22, hwnd, nullptr, g_inst, nullptr); SendMessage(h, WM_SETFONT, (WPARAM)(f ? f : g_font), TRUE); return h; };
    auto radio = [&](const wchar_t* txt, int id, int x, int y, int w, bool group, bool checked) { HWND h = CreateWindow(L"BUTTON", txt, WS_CHILD | WS_VISIBLE | BS_AUTORADIOBUTTON | (group ? WS_GROUP : 0), x, y, w, 22, hwnd, (HMENU)(INT_PTR)id, g_inst, nullptr); SendMessage(h, WM_SETFONT, (WPARAM)g_font, TRUE); if (checked) SendMessage(h, BM_SETCHECK, BST_CHECKED, 0); return h; };
    HWND title = CreateWindow(L"STATIC", L"Welcome to Heltava", WS_CHILD | WS_VISIBLE, 24, 10, 480, 46, hwnd, nullptr, g_inst, nullptr);
    SendMessage(title, WM_SETFONT, (WPARAM)g_fontTitle, TRUE);
    stat(L"Choose how your browser looks and works. You can change all of this later.", 24, 62, 500);
    stat(L"THEME", 24, 100, 200);
    radio(L"Dark", IDS_THEME_DARK, 24, 124, 120, true, g_setupDraft.theme == 0);
    radio(L"Light", IDS_THEME_LIGHT, 150, 124, 120, false, g_setupDraft.theme == 1);
    stat(L"ACCENT COLOUR", 24, 162, 200);
    for (int i = 0; i < 6; i++) { HWND b = CreateWindow(L"BUTTON", L"", WS_CHILD | WS_VISIBLE | BS_OWNERDRAW, 24 + i * 52, 188, 40, 34, hwnd, (HMENU)(INT_PTR)(IDS_ACCENT_BASE + i), g_inst, nullptr); (void)b; }
    stat(L"Click a colour to preview it as the selected accent.", 24, 228, 480);
    stat(L"SEARCH WITH", 24, 262, 200);
    radio(L"Heltava Engine (recommended)", IDS_SEARCH_BASE + 0, 24, 286, 250, true, g_setupDraft.search == 0);
    radio(L"DuckDuckGo", IDS_SEARCH_BASE + 1, 280, 286, 130, false, g_setupDraft.search == 1);
    radio(L"Bing", IDS_SEARCH_BASE + 2, 24, 312, 250, false, g_setupDraft.search == 2);
    radio(L"Google", IDS_SEARCH_BASE + 3, 280, 312, 130, false, g_setupDraft.search == 3);
    stat(L"WHEN HELTAVA OPENS, SHOW", 24, 348, 260);
    radio(L"Heltava Home", IDS_START_HOME, 24, 372, 160, true, g_setupDraft.startPage == 0);
    radio(L"Blank page", IDS_START_BLANK, 200, 372, 160, false, g_setupDraft.startPage == 1);
    HWND restore = CreateWindow(L"BUTTON", L"Reopen my tabs from last time", WS_CHILD | WS_VISIBLE | BS_AUTOCHECKBOX, 24, 404, 320, 22, hwnd, (HMENU)IDS_RESTORE, g_inst, nullptr);
    SendMessage(restore, WM_SETFONT, (WPARAM)g_font, TRUE);
    if (g_setupDraft.restore) SendMessage(restore, BM_SETCHECK, BST_CHECKED, 0);
    HWND start = CreateWindow(L"BUTTON", g_setupFirstRun ? L"Start browsing" : L"Save", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON, 268, 448, 150, 34, hwnd, (HMENU)IDS_START, g_inst, nullptr);
    SendMessage(start, WM_SETFONT, (WPARAM)g_font, TRUE);
    HWND cancel = CreateWindow(L"BUTTON", g_setupFirstRun ? L"Use defaults" : L"Cancel", WS_CHILD | WS_VISIBLE, 428, 448, 110, 34, hwnd, (HMENU)IDS_CANCEL, g_inst, nullptr);
    SendMessage(cancel, WM_SETFONT, (WPARAM)g_font, TRUE);
    return 0;
  }
  case WM_CTLCOLORSTATIC: case WM_CTLCOLORBTN: { HDC dc = (HDC)wp; SetTextColor(dc, Pal().text); SetBkColor(dc, Pal().bg); return (LRESULT)g_bgBrush; }
  case WM_DRAWITEM: {
    LPDRAWITEMSTRUCT dis = (LPDRAWITEMSTRUCT)lp;
    if (dis->CtlID >= (UINT)IDS_ACCENT_BASE && dis->CtlID < (UINT)IDS_ACCENT_BASE + 6) {
      int i = dis->CtlID - IDS_ACCENT_BASE;
      HBRUSH b = CreateSolidBrush(ACCENTS[i]); FillRect(dis->hDC, &dis->rcItem, b); DeleteObject(b);
      if (g_setupDraft.accent == i) { HBRUSH f1 = CreateSolidBrush(Pal().text); FrameRect(dis->hDC, &dis->rcItem, f1); DeleteObject(f1); RECT in = dis->rcItem; InflateRect(&in, -3, -3); HBRUSH f2 = CreateSolidBrush(Pal().bg); FrameRect(dis->hDC, &in, f2); DeleteObject(f2); }
      return TRUE;
    }
    break;
  }
  case WM_COMMAND: {
    int id = LOWORD(wp);
    if (id == IDS_THEME_DARK || id == IDS_THEME_LIGHT) g_setupDraft.theme = id == IDS_THEME_LIGHT ? 1 : 0;
    else if (id >= IDS_ACCENT_BASE && id < IDS_ACCENT_BASE + 6) { g_setupDraft.accent = id - IDS_ACCENT_BASE; for (int i = 0; i < 6; i++) InvalidateRect(GetDlgItem(hwnd, IDS_ACCENT_BASE + i), nullptr, TRUE); }
    else if (id >= IDS_SEARCH_BASE && id < IDS_SEARCH_BASE + 4) g_setupDraft.search = id - IDS_SEARCH_BASE;
    else if (id == IDS_START_HOME || id == IDS_START_BLANK) g_setupDraft.startPage = id == IDS_START_BLANK ? 1 : 0;
    else if (id == IDS_RESTORE) g_setupDraft.restore = SendMessage(GetDlgItem(hwnd, IDS_RESTORE), BM_GETCHECK, 0, 0) == BST_CHECKED;
    else if (id == IDS_START) { g_set = g_setupDraft; g_set.setupDone = true; SaveSettings(); ApplyThemeVisual(); DestroyWindow(hwnd); }
    else if (id == IDS_CANCEL) { if (g_setupFirstRun) { g_set.setupDone = true; SaveSettings(); ApplyThemeVisual(); } DestroyWindow(hwnd); }
    return 0;
  }
  case WM_CLOSE: if (g_setupFirstRun) { g_set.setupDone = true; SaveSettings(); } DestroyWindow(hwnd); return 0;
  case WM_DESTROY: g_setupWin = nullptr; if (g_main) { EnableWindow(g_main, TRUE); SetActiveWindow(g_main); if (g_tabList.empty()) StartTabs(); } return 0;
  }
  return DefWindowProc(hwnd, msg, wp, lp);
}
static void ShowSetup(bool firstRun) {
  if (g_setupWin) { SetForegroundWindow(g_setupWin); return; }
  g_setupDraft = g_set; g_setupFirstRun = firstRun;
  RECT mr; GetWindowRect(g_main, &mr);
  int W = 580, H = 520, x = mr.left + ((mr.right - mr.left) - W) / 2, y = mr.top + ((mr.bottom - mr.top) - H) / 2;
  EnableWindow(g_main, FALSE);
  CreateWindow(L"HeltavaSetupWin", firstRun ? L"Welcome to Heltava" : L"Heltava Setup", WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU, x < 0 ? CW_USEDEFAULT : x, y < 0 ? CW_USEDEFAULT : y, W, H, g_main, nullptr, g_inst, nullptr);
}

#ifdef HELTAVA_WEBVIEW2
typedef HRESULT (STDAPICALLTYPE* PFN_CreateWv2Env)(PCWSTR, PCWSTR, ICoreWebView2EnvironmentOptions*, ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler*);
static void InitWebView(HWND hwnd) {
  // Load Microsoft's loader DLL (Microsoft-signed) instead of linking the
  // static loader into this exe: keeps registry-probing loader code out of
  // our binary. Missing DLL -> readable-text fallback, app still runs.
  wchar_t exePath[MAX_PATH]; GetModuleFileName(nullptr, exePath, MAX_PATH);
  std::wstring dllPath = exePath;
  size_t slash = dllPath.find_last_of(L"\\/");
  dllPath = (slash == std::wstring::npos) ? L"WebView2Loader.dll" : dllPath.substr(0, slash + 1) + L"WebView2Loader.dll";
  HMODULE dll = LoadLibraryW(dllPath.c_str());
  if (!dll) dll = LoadLibraryW(L"WebView2Loader.dll");
  if (!dll) return;
  auto createEnv = (PFN_CreateWv2Env)GetProcAddress(dll, "CreateCoreWebView2EnvironmentWithOptions");
  if (!createEnv) return;
  std::wstring udf = DataDir() + L"\\WebView2";
  createEnv(nullptr, udf.c_str(), nullptr,
    Microsoft::WRL::Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
      [hwnd](HRESULT hr, ICoreWebView2Environment* env) -> HRESULT {
        if (FAILED(hr) || !env) return S_OK; // no runtime: text fallback stays
        env->CreateCoreWebView2Controller(hwnd, Microsoft::WRL::Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
          [hwnd](HRESULT hr2, ICoreWebView2Controller* ctl) -> HRESULT {
            if (FAILED(hr2) || !ctl) return S_OK;
            g_wvCtl = ctl; ctl->get_CoreWebView2(&g_wv);
            g_wvReady = g_wv != nullptr;
            if (g_wvCtl) g_wvCtl->put_IsVisible(FALSE);
            if (g_wv) {
              EventRegistrationToken tok;
              g_wv->add_SourceChanged(Microsoft::WRL::Callback<ICoreWebView2SourceChangedEventHandler>(
                [](ICoreWebView2*, ICoreWebView2SourceChangedEventArgs*) -> HRESULT {
                  LPWSTR src = nullptr;
                  if (SUCCEEDED(g_wv->get_Source(&src)) && src) { SetWindowText(g_addr, src); CoTaskMemFree(src); }
                  LPWSTR title = nullptr;
                  if (SUCCEEDED(g_wv->get_DocumentTitle(&title)) && title) { if (wcslen(title)) SetTabTitle(CurrentTab(), title); CoTaskMemFree(title); }
                  return S_OK;
                }).Get(), &tok);
            }
            Layout(hwnd); ShowEntry();
            return S_OK;
          }).Get());
        return S_OK;
      }).Get());
}
#endif

static LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
  switch (msg) {
  case WM_CREATE: {
    g_main = hwnd;
    g_tabs = CreateWindow(L"HeltavaTabStrip", L"", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, hwnd, (HMENU)ID_TABS, g_inst, nullptr);
    MakeButton(hwnd, ID_SETUP, L"\u2699"); MakeButton(hwnd, ID_PINBTN, L"\u2606 Pin"); MakeButton(hwnd, ID_DOTS, L"\u22EE");
    g_back = MakeButton(hwnd, ID_BACK, L"\u2190"); g_fwd = MakeButton(hwnd, ID_FWD, L"\u2192");
    MakeButton(hwnd, ID_RELOAD, L"\u27F3"); MakeButton(hwnd, ID_HOME, L"\u2302");
    g_addr = CreateWindowEx(WS_EX_CLIENTEDGE, L"EDIT", L"", WS_CHILD | WS_VISIBLE | ES_AUTOHSCROLL, 0, 0, 10, 10, hwnd, (HMENU)ID_ADDR, g_inst, nullptr);
    SendMessage(g_addr, WM_SETFONT, (WPARAM)g_font, TRUE);
    SetWindowSubclass(g_addr, EditEnterSubclass, 1, 0);
    MakeButton(hwnd, ID_GO, L"Go");
    g_content = CreateWindowEx(WS_EX_CLIENTEDGE, L"EDIT", L"", WS_CHILD | WS_VISIBLE | WS_VSCROLL | ES_MULTILINE | ES_READONLY | ES_AUTOVSCROLL, 0, 0, 10, 10, hwnd, (HMENU)ID_CONTENT, g_inst, nullptr);
    SendMessage(g_content, WM_SETFONT, (WPARAM)g_fontMono, TRUE);
    g_results = CreateWindowEx(WS_EX_CLIENTEDGE, L"LISTBOX", L"", WS_CHILD | WS_VSCROLL | LBS_NOTIFY, 0, 0, 10, 10, hwnd, (HMENU)ID_RESULTS, g_inst, nullptr);
    SendMessage(g_results, WM_SETFONT, (WPARAM)g_font, TRUE);
    SetWindowSubclass(g_results, ResultsSubclass, 2, 0);
    g_snippet = CreateWindowEx(WS_EX_CLIENTEDGE, L"EDIT", L"", WS_CHILD | ES_MULTILINE | ES_READONLY | ES_AUTOVSCROLL, 0, 0, 10, 10, hwnd, (HMENU)ID_SNIPPET, g_inst, nullptr);
    SendMessage(g_snippet, WM_SETFONT, (WPARAM)g_font, TRUE);
    // Home screen (shell-UI styled): wordmark, tagline, search, pinned tiles.
    g_homeTitle = CreateWindow(L"STATIC", L"Heltava", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, hwnd, nullptr, g_inst, nullptr);
    SendMessage(g_homeTitle, WM_SETFONT, (WPARAM)g_fontTitle, TRUE);
    g_homeTag = CreateWindow(L"STATIC", L"Your browser. Your experience.", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, hwnd, nullptr, g_inst, nullptr);
    SendMessage(g_homeTag, WM_SETFONT, (WPARAM)g_font, TRUE);
    g_homeSearch = CreateWindowEx(WS_EX_CLIENTEDGE, L"EDIT", L"", WS_CHILD | WS_VISIBLE | ES_AUTOHSCROLL, 0, 0, 10, 10, hwnd, (HMENU)ID_HOME_SEARCH, g_inst, nullptr);
    SendMessage(g_homeSearch, WM_SETFONT, (WPARAM)g_font, TRUE);
    SetWindowSubclass(g_homeSearch, EditEnterSubclass, 3, 0);
    SendMessage(g_homeSearch, EM_SETCUEBANNER, TRUE, (LPARAM)L"Search Heltava Engine or type an address");
    g_homeGo = MakeButton(hwnd, ID_HOME_GO, L"Search");
    g_homePinsLabel = CreateWindow(L"STATIC", L"PINNED", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, hwnd, nullptr, g_inst, nullptr);
    SendMessage(g_homePinsLabel, WM_SETFONT, (WPARAM)g_font, TRUE);
    g_homeHint = CreateWindow(L"STATIC", L"Pin the current page with the \u2606 Pin button or Ctrl+D. Remove a pin with its \u00D7.", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, hwnd, nullptr, g_inst, nullptr);
    SendMessage(g_homeHint, WM_SETFONT, (WPARAM)g_font, TRUE);
    g_status = CreateWindow(STATUSCLASSNAME, L"", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, hwnd, (HMENU)ID_STATUS, g_inst, nullptr);
    LoadPins(); RebuildTiles();
    if (g_set.setupDone) StartTabs();
#ifdef HELTAVA_WEBVIEW2
    InitWebView(hwnd);
#endif
    return 0;
  }
  case WM_SIZE: Layout(hwnd); return 0;
  case WM_ERASEBKGND: { RECT r; GetClientRect(hwnd, &r); HBRUSH b = CreateSolidBrush(Pal().bg); FillRect((HDC)wp, &r, b); DeleteObject(b); return 1; }
  case WM_CTLCOLOREDIT: case WM_CTLCOLORLISTBOX: {
    HDC dc = (HDC)wp; SetTextColor(dc, Pal().text); SetBkColor(dc, Pal().input); return (LRESULT)g_editBrush;
  }
  case WM_CTLCOLORSTATIC: {
    HDC dc = (HDC)wp; SetTextColor(dc, (HWND)lp == g_homeTag ? Pal().muted : Pal().text); SetBkColor(dc, Pal().bg); return (LRESULT)g_bgBrush;
  }
  case WM_DRAWITEM: {
    LPDRAWITEMSTRUCT dis = (LPDRAWITEMSTRUCT)lp;
    if (dis->CtlID >= (UINT)ID_TILE_BASE && dis->CtlID < (UINT)(ID_TILE_BASE + (int)g_pins.size())) {
      const Pin& pin = g_pins[dis->CtlID - ID_TILE_BASE];
      bool pressed = (dis->itemState & ODS_SELECTED) != 0;
      HBRUSH bg = CreateSolidBrush(pressed ? Pal().surface2 : Pal().surface);
      FillRect(dis->hDC, &dis->rcItem, bg); DeleteObject(bg);
      HBRUSH border = CreateSolidBrush(Pal().border);
      FrameRect(dis->hDC, &dis->rcItem, border); DeleteObject(border);
      RECT accent = dis->rcItem; accent.right = accent.left + 3;
      HBRUSH acc = CreateSolidBrush(Accent()); FillRect(dis->hDC, &accent, acc); DeleteObject(acc);
      SetBkMode(dis->hDC, TRANSPARENT);
      SelectObject(dis->hDC, g_font);
      RECT tr = dis->rcItem; tr.left += 12; tr.top += 9; tr.right -= 26;
      SetTextColor(dis->hDC, Pal().text);
      DrawText(dis->hDC, pin.title.c_str(), -1, &tr, DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS);
      RECT hr = dis->rcItem; hr.left += 12; hr.top += 32; hr.right -= 26;
      SetTextColor(dis->hDC, Pal().muted);
      std::wstring host = HostOf(pin.url);
      DrawText(dis->hDC, host.c_str(), -1, &hr, DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS);
      return TRUE;
    }
    break;
  }
  case WM_COMMAND: {
    int id = LOWORD(wp);
    if (id >= ID_TILE_BASE && id < ID_TILE_BASE + (int)g_pins.size()) { Navigate(g_pins[id - ID_TILE_BASE].url); return 0; }
    if (id >= ID_TILEDEL_BASE && id < ID_TILEDEL_BASE + (int)g_pins.size()) {
      g_pins.erase(g_pins.begin() + (id - ID_TILEDEL_BASE)); SavePins(); RebuildTiles(); ShowEntry(); return 0;
    }
    if (id == ID_RESULTS) {
      if (HIWORD(wp) == LBN_DBLCLK) OpenSelectedResult();
      else if (HIWORD(wp) == LBN_SELCHANGE) UpdateSnippet();
      return 0;
    }
    if (id == ID_DOTS) {
      HMENU menu = CreatePopupMenu();
      AppendMenu(menu, MF_STRING, IDM_MENU_NEWTAB, L"New Tab\tCtrl+T");
      AppendMenu(menu, MF_SEPARATOR, 0, nullptr);
      AppendMenu(menu, MF_STRING, IDM_MENU_NEWS, L"News");
      AppendMenu(menu, MF_STRING, IDM_MENU_MAPS, L"Maps");
      AppendMenu(menu, MF_SEPARATOR, 0, nullptr);
      AppendMenu(menu, MF_STRING, IDM_MENU_EXTENSIONS, L"Extensions");
      AppendMenu(menu, MF_STRING, IDM_MENU_SETTINGS, L"Settings");
      AppendMenu(menu, MF_SEPARATOR, 0, nullptr);
      AppendMenu(menu, MF_STRING, IDM_MENU_ABOUT, L"About Heltava");
      RECT br; GetWindowRect(GetDlgItem(hwnd, ID_DOTS), &br);
      TrackPopupMenu(menu, TPM_LEFTALIGN | TPM_TOPALIGN, br.left, br.bottom, 0, hwnd, nullptr);
      DestroyMenu(menu);
      return 0;
    }
    if (id == IDM_MENU_NEWTAB) NewTab();
    else if (id == IDM_MENU_NEWS) NewTab(L"heltava://news");
    else if (id == IDM_MENU_MAPS) NewTab(L"heltava://maps");
    else if (id == IDM_MENU_EXTENSIONS) NewTab(L"heltava://extensions");
    else if (id == IDM_MENU_SETTINGS) ShowSetup(false);
    else if (id == IDM_MENU_ABOUT) NewTab(L"heltava://about");
    else if (id == ID_GO) Navigate(GetText(g_addr));
    else if (id == ID_HOME_GO) Navigate(GetText(g_homeSearch));
    else if (id == ID_NEW) NewTab();
    else if (id == ID_PINBTN || id == IDM_PIN) PinCurrent();
    else if (id == ID_SETUP) ShowSetup(false);
    else if (id == ID_CLOSE) CloseTabAt(CurrentTab());
    else if (id == ID_HOME) Navigate(L"about:home");
    else if (id == ID_RELOAD) {
#ifdef HELTAVA_WEBVIEW2
      if (g_view == VIEW_WEB && g_wv) { g_wv->Reload(); return 0; }
#endif
      Entry* e = CurrentEntry(); if (e) Navigate(e->url); }
    else if (id == ID_BACK) {
#ifdef HELTAVA_WEBVIEW2
      if (g_view == VIEW_WEB && g_wv) { BOOL can = FALSE; if (SUCCEEDED(g_wv->get_CanGoBack(&can)) && can) { g_wv->GoBack(); return 0; } }
#endif
      int pos = CurrentTab(); if (pos >= 0 && g_tabList[pos].idx > 0) { g_tabList[pos].idx--; ShowEntry(); } }
    else if (id == ID_FWD) {
#ifdef HELTAVA_WEBVIEW2
      if (g_view == VIEW_WEB && g_wv) { BOOL can = FALSE; if (SUCCEEDED(g_wv->get_CanGoForward(&can)) && can) { g_wv->GoForward(); return 0; } }
#endif
      int pos = CurrentTab(); if (pos >= 0 && g_tabList[pos].idx + 1 < (int)g_tabList[pos].hist.size()) { g_tabList[pos].idx++; ShowEntry(); } }
    else if (id == IDM_NEW_TAB) NewTab();
    else if (id == IDM_CLOSE_TAB) SendMessage(hwnd, WM_COMMAND, ID_CLOSE, 0);
    else if (id == IDM_FOCUS_ADDR) { SetFocus(g_addr); SendMessage(g_addr, EM_SETSEL, 0, -1); }
    return 0;
  }
  case WM_TAB_ACTIVATE: g_activeTab = (int)wp; if (g_tabs) InvalidateRect(g_tabs, nullptr, TRUE); ShowEntry(); return 0;
  case WM_TAB_CLOSE: CloseTabAt((int)wp); return 0;
  case WM_FETCH_DONE: {
    auto* result = (FetchResult*)lp;
    if (result->tabPos >= 0 && result->tabPos < (int)g_tabList.size()) {
      Entry e; e.url = result->url; e.title = result->title; e.text = result->text;
      e.isSearch = result->isSearch && !result->results.empty(); e.isNews = result->isNews; e.results = result->results; e.source = result->source;
      PushEntry(result->tabPos, e);
    }
    delete result; return 0;
  }
  case WM_DESTROY: SaveSession(); PostQuitMessage(0); return 0;
  }
  return DefWindowProc(hwnd, msg, wp, lp);
}
int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, LPWSTR, int show) {
  g_inst = inst;
#ifdef HELTAVA_WEBVIEW2
  CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
#endif
  LoadSettings();
  INITCOMMONCONTROLSEX icc{ sizeof(icc), ICC_BAR_CLASSES };
  InitCommonControlsEx(&icc);
  g_font = CreateFont(-13, 0, 0, 0, FW_NORMAL, 0, 0, 0, 0, 0, 0, 0, 0, L"Segoe UI");
  g_fontMono = CreateFont(-13, 0, 0, 0, FW_NORMAL, 0, 0, 0, 0, 0, 0, 0, 0, L"Consolas");
  g_fontTitle = CreateFont(-30, 0, 0, 0, FW_SEMIBOLD, 0, 0, 0, 0, 0, 0, 0, 0, L"Segoe UI");
  g_bgBrush = CreateSolidBrush(Pal().bg); g_editBrush = CreateSolidBrush(Pal().input);
  WNDCLASS wc{}; wc.lpfnWndProc = WndProc; wc.hInstance = inst; wc.lpszClassName = L"HeltavaMain";
  wc.hbrBackground = g_bgBrush; wc.hCursor = LoadCursor(nullptr, IDC_ARROW); wc.hIcon = LoadIcon(inst, MAKEINTRESOURCE(1));
  RegisterClass(&wc);
  WNDCLASS tc{}; tc.lpfnWndProc = TabStripProc; tc.hInstance = inst; tc.lpszClassName = L"HeltavaTabStrip"; tc.hCursor = LoadCursor(nullptr, IDC_ARROW);
  RegisterClass(&tc);
  WNDCLASS sc{}; sc.lpfnWndProc = SetupProc; sc.hInstance = inst; sc.lpszClassName = L"HeltavaSetupWin"; sc.hbrBackground = g_bgBrush; sc.hCursor = LoadCursor(nullptr, IDC_ARROW); sc.hIcon = LoadIcon(inst, MAKEINTRESOURCE(1));
  RegisterClass(&sc);
  HWND hwnd = CreateWindow(L"HeltavaMain", L"Heltava \u2014 Native Preview", WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT, 1080, 720, nullptr, nullptr, inst, nullptr);
  ACCEL accels[] = { { (BYTE)(FCONTROL | FVIRTKEY), 'T', IDM_NEW_TAB }, { (BYTE)(FCONTROL | FVIRTKEY), 'W', IDM_CLOSE_TAB }, { (BYTE)(FCONTROL | FVIRTKEY), 'L', IDM_FOCUS_ADDR }, { (BYTE)(FCONTROL | FVIRTKEY), 'D', IDM_PIN } };
  HACCEL accelTable = CreateAcceleratorTable(accels, 4);
  ShowWindow(hwnd, show); UpdateWindow(hwnd);
  if (!g_set.setupDone) ShowSetup(true); // first launch: choose everything, then StartTabs runs
  MSG msg;
  while (GetMessage(&msg, nullptr, 0, 0)) {
    if (!TranslateAccelerator(hwnd, accelTable, &msg)) { TranslateMessage(&msg); DispatchMessage(&msg); }
  }
  return 0;
}
