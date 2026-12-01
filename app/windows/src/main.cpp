// Heltava Native Preview — a real native Windows application (Win32, no Chromium,
// no WebView). It fetches pages with WinHTTP and renders readable text (like a
// permanent reader view). It is NOT the Gecko browser: no JS, no CSS layout, no
// media. Its purpose is a native, sharp/flat Heltava window you can run today;
// the production heltava.exe comes from the Gecko build (engine/bootstrap).
#define UNICODE
#define _UNICODE
#define _WIN32_WINNT 0x0601
#include <windows.h>
#include <commctrl.h>
#include <winhttp.h>
#include <string>
#include <cwctype>
#include <cctype>
#include <cstdio>
#include <vector>
#include <thread>

static const wchar_t* APP_TITLE = L"Heltava";
static HINSTANCE g_inst;
static HWND g_main, g_tabs, g_addr, g_content, g_status, g_back, g_fwd;
static HFONT g_font, g_fontMono;
static HBRUSH g_bgBrush, g_editBrush;

struct Entry { std::wstring url, title, text; };
struct Tab { std::vector<Entry> hist; int idx = -1; };
static std::vector<Tab> g_tabList;
static int g_fetchSeq = 0;

enum { ID_TABS = 100, ID_NEW = 110, ID_CLOSE = 115, ID_BACK = 111, ID_FWD = 112, ID_RELOAD = 113, ID_HOME = 114, ID_ADDR = 120, ID_GO = 121, ID_CONTENT = 130, ID_STATUS = 140 };
enum { IDM_NEW_TAB = 2001, IDM_CLOSE_TAB = 2002, IDM_FOCUS_ADDR = 2003 };
static const UINT WM_FETCH_DONE = WM_APP + 1;
struct FetchResult { int seq; int tabPos; std::wstring url, title, text; };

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
static bool FetchUrl(const std::wstring& url, std::wstring& title, std::wstring& text, std::wstring& err) {
  URL_COMPONENTS uc{}; uc.dwStructSize = sizeof(uc);
  std::vector<wchar_t> host(256), path(4096);
  uc.lpszHostName = host.data(); uc.dwHostNameLength = (DWORD)host.size();
  uc.lpszUrlPath = path.data(); uc.dwUrlPathLength = (DWORD)path.size();
  if (!WinHttpCrackUrl(url.c_str(), 0, 0, &uc)) { err = L"Invalid URL"; return false; }
  HINTERNET session = WinHttpOpen(L"Heltava/1.2 (Native Preview)", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, nullptr, nullptr, 0);
  if (!session) { err = L"WinHTTP unavailable"; return false; }
  std::wstring hostname(host.data(), uc.dwHostNameLength), urlpath(path.data(), uc.dwUrlPathLength);
  HINTERNET conn = WinHttpConnect(session, hostname.c_str(), uc.nPort, 0);
  HINTERNET req = conn ? WinHttpOpenRequest(conn, L"GET", urlpath.empty() ? L"/" : urlpath.c_str(), nullptr, nullptr, nullptr,
      uc.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0) : nullptr;
  bool ok = false;
  if (req && WinHttpSendRequest(req, nullptr, 0, nullptr, 0, 0, 0) && WinHttpReceiveResponse(req, nullptr)) {
    std::string body;
    for (;;) { DWORD avail = 0; if (!WinHttpQueryDataAvailable(req, &avail) || avail == 0) break;
      std::string chunk(avail, '\0'); DWORD read = 0; if (!WinHttpReadData(req, &chunk[0], (DWORD)chunk.size(), &read)) break; chunk.resize(read); body += chunk; if (body.size() > 8000000) break; }
    std::wstring wide = Utf8ToWide(body);
    if (Lower(wide).find(L"<html") != std::wstring::npos || Lower(wide).find(L"<!doctype") != std::wstring::npos) HtmlToText(wide, title, text);
    else { title = url; text = wide; }
    ok = true;
  } else err = L"Could not load " + url;
  if (req) WinHttpCloseHandle(req); if (conn) WinHttpCloseHandle(conn); WinHttpCloseHandle(session);
  return ok;
}
static std::wstring HomeText() {
  return L"Heltava — Native Preview\r\nYour browser. Your experience.\r\n\r\n"
         L"Type a web address or search in the address bar and press Enter.\r\n"
         L"Pages are fetched directly and shown as readable text (reader-style).\r\n"
         L"No JavaScript, no CSS layout, no images in this native preview —\r\n"
         L"full rendering arrives with the Gecko build of Heltava.\r\n\r\n"
         L"Try:  example.org  ·  en.wikipedia.org/wiki/Gecko_(software)  ·  developer.mozilla.org\r\n"
         L"Keys:  Ctrl+T new tab · Ctrl+W close tab · Ctrl+L address bar\r\n";
}
static int CurrentTab() { return (int)SendMessage(g_tabs, TCM_GETCURSEL, 0, 0); }
static void SetTabTitle(int pos, const std::wstring& title) {
  std::wstring t = title.size() > 28 ? title.substr(0, 28) + L"…" : title;
  TCITEM item{}; item.mask = TCIF_TEXT; item.pszText = (LPWSTR)t.c_str();
  SendMessage(g_tabs, TCM_SETITEM, pos, (LPARAM)&item);
}
static void ShowEntry() {
  int pos = CurrentTab(); if (pos < 0 || pos >= (int)g_tabList.size()) return;
  Tab& tab = g_tabList[pos]; if (tab.idx < 0 || tab.idx >= (int)tab.hist.size()) return;
  Entry& e = tab.hist[tab.idx];
  SetWindowText(g_content, e.text.c_str());
  SetWindowText(g_addr, e.url.c_str());
  SetWindowText(g_status, (e.url + L"  ·  Heltava Native Preview (text rendering; Gecko build renders fully)").c_str());
  EnableWindow(g_back, tab.idx > 0); EnableWindow(g_fwd, tab.idx + 1 < (int)tab.hist.size());
  SetTabTitle(pos, e.title.empty() ? e.url : e.title);
}
static void PushEntry(int pos, const Entry& e) {
  if (pos < 0 || pos >= (int)g_tabList.size()) return;
  Tab& tab = g_tabList[pos];
  tab.hist.resize(tab.idx + 1); tab.hist.push_back(e); tab.idx++;
  if (pos == CurrentTab()) ShowEntry();
}
static void Navigate(const std::wstring& rawInput) {
  std::wstring input = rawInput;
  size_t a = input.find_first_not_of(L" \t"); if (a == std::wstring::npos) return;
  input = input.substr(a, input.find_last_not_of(L" \t") - a + 1);
  int pos = CurrentTab(); if (pos < 0) return;
  if (input == L"about:home" || input == L"heltava://home") { PushEntry(pos, { L"about:home", L"Heltava", HomeText() }); return; }
  std::wstring url;
  if (StartsWithI(input, L"http://") || StartsWithI(input, L"https://")) url = input;
  else if (input.find(L'.') != std::wstring::npos && input.find(L' ') == std::wstring::npos) url = L"https://" + input;
  else { // search: DuckDuckGo HTML endpoint (text-friendly; Heltava Engine backend plugs in here later)
    std::string utf8 = WideToUtf8(input), enc;
    for (unsigned char ch : utf8) {
      if (isalnum(ch) || ch == '-' || ch == '_' || ch == '.' || ch == '~') enc += (char)ch;
      else if (ch == ' ') enc += '+';
      else { char buf[4]; snprintf(buf, sizeof(buf), "%%%02X", ch); enc += buf; }
    }
    url = L"https://duckduckgo.com/html/?q=" + Utf8ToWide(enc);
  }
  SetWindowText(g_status, (L"Loading " + url + L"…").c_str());
  auto* result = new FetchResult{ ++g_fetchSeq, pos, url, L"", L"" };
  std::thread([result]() {
    std::wstring title, text, err;
    if (FetchUrl(result->url, title, text, err)) { result->title = title.empty() ? result->url : title; result->text = text; }
    else result->text = L"Could not load this page.\r\n\r\n" + err + L"\r\n\r\nCheck the address, your connection, and try again.";
    PostMessage(g_main, WM_FETCH_DONE, 0, (LPARAM)result);
  }).detach();
}
static void NewTab(const std::wstring& url = L"about:home") {
  g_tabList.push_back(Tab());
  int pos = (int)g_tabList.size() - 1;
  TCITEM item{}; item.mask = TCIF_TEXT; item.pszText = (LPWSTR)L"New Tab";
  SendMessage(g_tabs, TCM_INSERTITEM, pos, (LPARAM)&item);
  SendMessage(g_tabs, TCM_SETCURSEL, pos, 0);
  Navigate(url);
}
static LRESULT CALLBACK AddrSubclass(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp, UINT_PTR, DWORD_PTR) {
  if (msg == WM_KEYDOWN && wp == VK_RETURN) { wchar_t buf[4096]; GetWindowText(hwnd, buf, 4096); Navigate(buf); return 0; }
  return DefSubclassProc(hwnd, msg, wp, lp);
}
static void Layout(HWND hwnd) {
  RECT r; GetClientRect(hwnd, &r); int w = r.right;
  MoveWindow(g_tabs, 0, 0, w - 64, 30, TRUE);
  MoveWindow(GetDlgItem(hwnd, ID_NEW), w - 62, 2, 28, 26, TRUE);
  MoveWindow(GetDlgItem(hwnd, ID_CLOSE), w - 32, 2, 28, 26, TRUE);
  int y = 34;
  MoveWindow(g_back, 4, y, 34, 26, TRUE); MoveWindow(g_fwd, 40, y, 34, 26, TRUE);
  MoveWindow(GetDlgItem(hwnd, ID_RELOAD), 76, y, 34, 26, TRUE); MoveWindow(GetDlgItem(hwnd, ID_HOME), 112, y, 34, 26, TRUE);
  MoveWindow(g_addr, 150, y + 1, w - 196, 24, TRUE); MoveWindow(GetDlgItem(hwnd, ID_GO), w - 44, y, 40, 26, TRUE);
  int statusH = 22;
  MoveWindow(g_content, 0, y + 32, w, r.bottom - (y + 32) - statusH, TRUE);
  SendMessage(g_status, WM_SIZE, 0, 0);
}
static HWND MakeButton(HWND parent, int id, const wchar_t* text, DWORD style = 0) {
  HWND h = CreateWindow(L"BUTTON", text, WS_CHILD | WS_VISIBLE | BS_FLAT | style, 0, 0, 10, 10, parent, (HMENU)(INT_PTR)id, g_inst, nullptr);
  SendMessage(h, WM_SETFONT, (WPARAM)g_font, TRUE); return h;
}
static LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
  switch (msg) {
  case WM_CREATE: {
    g_main = hwnd;
    g_tabs = CreateWindow(WC_TABCONTROL, L"", WS_CHILD | WS_VISIBLE | TCS_FLATBUTTONS, 0, 0, 10, 10, hwnd, (HMENU)ID_TABS, g_inst, nullptr);
    SendMessage(g_tabs, WM_SETFONT, (WPARAM)g_font, TRUE);
    MakeButton(hwnd, ID_NEW, L"+"); MakeButton(hwnd, ID_CLOSE, L"×");
    g_back = MakeButton(hwnd, ID_BACK, L"←"); g_fwd = MakeButton(hwnd, ID_FWD, L"→");
    MakeButton(hwnd, ID_RELOAD, L"⟳"); MakeButton(hwnd, ID_HOME, L"⌂");
    g_addr = CreateWindowEx(WS_EX_CLIENTEDGE, L"EDIT", L"", WS_CHILD | WS_VISIBLE | ES_AUTOHSCROLL, 0, 0, 10, 10, hwnd, (HMENU)ID_ADDR, g_inst, nullptr);
    SendMessage(g_addr, WM_SETFONT, (WPARAM)g_font, TRUE);
    SetWindowSubclass(g_addr, AddrSubclass, 1, 0);
    MakeButton(hwnd, ID_GO, L"Go");
    g_content = CreateWindowEx(WS_EX_CLIENTEDGE, L"EDIT", L"", WS_CHILD | WS_VISIBLE | WS_VSCROLL | ES_MULTILINE | ES_READONLY | ES_AUTOVSCROLL, 0, 0, 10, 10, hwnd, (HMENU)ID_CONTENT, g_inst, nullptr);
    SendMessage(g_content, WM_SETFONT, (WPARAM)g_fontMono, TRUE);
    g_status = CreateWindow(STATUSCLASSNAME, L"", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, hwnd, (HMENU)ID_STATUS, g_inst, nullptr);
    NewTab();
    return 0;
  }
  case WM_SIZE: Layout(hwnd); return 0;
  case WM_CTLCOLOREDIT: case WM_CTLCOLORSTATIC: {
    HDC dc = (HDC)wp; SetTextColor(dc, RGB(233, 233, 234)); SetBkColor(dc, RGB(23, 24, 26)); return (LRESULT)g_editBrush;
  }
  case WM_COMMAND: {
    int id = LOWORD(wp);
    wchar_t buf[4096];
    if (id == ID_GO) { GetWindowText(g_addr, buf, 4096); Navigate(buf); }
    else if (id == ID_NEW) NewTab();
    else if (id == ID_CLOSE) { int pos = CurrentTab(); if (g_tabList.size() > 1 && pos >= 0) { g_tabList.erase(g_tabList.begin() + pos); SendMessage(g_tabs, TCM_DELETEITEM, pos, 0); SendMessage(g_tabs, TCM_SETCURSEL, pos > 0 ? pos - 1 : 0, 0); ShowEntry(); } }
    else if (id == ID_HOME) Navigate(L"about:home");
    else if (id == ID_RELOAD) { int pos = CurrentTab(); if (pos >= 0 && g_tabList[pos].idx >= 0) Navigate(g_tabList[pos].hist[g_tabList[pos].idx].url); }
    else if (id == ID_BACK) { int pos = CurrentTab(); if (pos >= 0 && g_tabList[pos].idx > 0) { g_tabList[pos].idx--; ShowEntry(); } }
    else if (id == ID_FWD) { int pos = CurrentTab(); if (pos >= 0 && g_tabList[pos].idx + 1 < (int)g_tabList[pos].hist.size()) { g_tabList[pos].idx++; ShowEntry(); } }
    else if (id == IDM_NEW_TAB) NewTab();
    else if (id == IDM_CLOSE_TAB) SendMessage(hwnd, WM_COMMAND, ID_CLOSE, 0);
    else if (id == IDM_FOCUS_ADDR) { SetFocus(g_addr); SendMessage(g_addr, EM_SETSEL, 0, -1); }
    return 0;
  }
  case WM_NOTIFY: {
    if (((LPNMHDR)lp)->idFrom == ID_TABS && ((LPNMHDR)lp)->code == TCN_SELCHANGE) ShowEntry();
    return 0;
  }
  case WM_FETCH_DONE: {
    auto* result = (FetchResult*)lp;
    if (result->tabPos >= 0 && result->tabPos < (int)g_tabList.size())
      PushEntry(result->tabPos, { result->url, result->title, result->text });
    delete result; return 0;
  }
  case WM_DESTROY: PostQuitMessage(0); return 0;
  }
  return DefWindowProc(hwnd, msg, wp, lp);
}
int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, LPWSTR, int show) {
  g_inst = inst;
  INITCOMMONCONTROLSEX icc{ sizeof(icc), ICC_TAB_CLASSES | ICC_BAR_CLASSES };
  InitCommonControlsEx(&icc);
  g_font = CreateFont(-13, 0, 0, 0, FW_NORMAL, 0, 0, 0, 0, 0, 0, 0, 0, L"Segoe UI");
  g_fontMono = CreateFont(-13, 0, 0, 0, FW_NORMAL, 0, 0, 0, 0, 0, 0, 0, 0, L"Consolas");
  g_bgBrush = CreateSolidBrush(RGB(20, 21, 23)); g_editBrush = CreateSolidBrush(RGB(23, 24, 26));
  WNDCLASS wc{}; wc.lpfnWndProc = WndProc; wc.hInstance = inst; wc.lpszClassName = L"HeltavaMain";
  wc.hbrBackground = g_bgBrush; wc.hCursor = LoadCursor(nullptr, IDC_ARROW); wc.hIcon = LoadIcon(inst, MAKEINTRESOURCE(1));
  RegisterClass(&wc);
  HWND hwnd = CreateWindow(L"HeltavaMain", L"Heltava — Native Preview", WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT, 1080, 720, nullptr, nullptr, inst, nullptr);
  ACCEL accels[] = { { (BYTE)(FCONTROL | FVIRTKEY), 'T', IDM_NEW_TAB }, { (BYTE)(FCONTROL | FVIRTKEY), 'W', IDM_CLOSE_TAB }, { (BYTE)(FCONTROL | FVIRTKEY), 'L', IDM_FOCUS_ADDR } };
  HACCEL accelTable = CreateAcceleratorTable(accels, 3);
  ShowWindow(hwnd, show); UpdateWindow(hwnd);
  MSG msg;
  while (GetMessage(&msg, nullptr, 0, 0)) {
    if (!TranslateAccelerator(hwnd, accelTable, &msg)) { TranslateMessage(&msg); DispatchMessage(&msg); }
  }
  return 0;
}
