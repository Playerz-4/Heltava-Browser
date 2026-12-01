// Heltava launch test — window only, NO network code, NO threads.
// If this also gets "Windows cannot access this file", the PC is blocking
// ALL unsigned apps (Smart App Control / Defender policy / managed device),
// and no rebuild can change that. If this runs but heltava.exe does not,
// the blocker dislikes the full binary specifically and we restructure it.
#define UNICODE
#define _UNICODE
#define _WIN32_WINNT 0x0601
#include <windows.h>
static LRESULT CALLBACK WndProc(HWND h, UINT m, WPARAM w, LPARAM l) {
  if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
  if (m == WM_PAINT) {
    PAINTSTRUCT ps; HDC dc = BeginPaint(h, &ps);
    RECT r; GetClientRect(h, &r);
    HBRUSH bg = CreateSolidBrush(RGB(20, 21, 23)); FillRect(dc, &r, bg); DeleteObject(bg);
    SetBkMode(dc, TRANSPARENT); SetTextColor(dc, RGB(233, 233, 234));
    HFONT f = CreateFont(-16, 0, 0, 0, FW_NORMAL, 0, 0, 0, 0, 0, 0, 0, 0, L"Segoe UI");
    SelectObject(dc, f);
    DrawText(dc, L"Heltava launch test OK.\r\n\r\nIf you can read this, your PC CAN run unsigned Heltava builds.\r\nClose this and run heltava.exe. If heltava.exe still gives\r\n'Windows cannot access this file' but this test ran,\r\ntell the developer exactly that.", -1, &r, DT_CENTER | DT_VCENTER);
    DeleteObject(f); EndPaint(h, &ps); return 0;
  }
  return DefWindowProc(h, m, w, l);
}
int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, LPWSTR, int show) {
  WNDCLASS wc{}; wc.lpfnWndProc = WndProc; wc.hInstance = inst; wc.lpszClassName = L"HeltavaTest";
  wc.hbrBackground = CreateSolidBrush(RGB(20, 21, 23)); wc.hCursor = LoadCursor(nullptr, IDC_ARROW);
  RegisterClass(&wc);
  HWND h = CreateWindow(L"HeltavaTest", L"Heltava — Launch Test", WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT, 640, 360, nullptr, nullptr, inst, nullptr);
  ShowWindow(h, show); UpdateWindow(h);
  MSG msg; while (GetMessage(&msg, nullptr, 0, 0)) { TranslateMessage(&msg); DispatchMessage(&msg); }
  return 0;
}
