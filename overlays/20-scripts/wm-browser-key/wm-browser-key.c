#include <ctype.h>
#include <glob.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <X11/keysym.h>
#include <X11/extensions/XTest.h>

static int is_browser_class(const char *s) {
    if (!s) return 0;
    char lower[256];
    size_t n = strlen(s);
    if (n >= sizeof lower) n = sizeof lower - 1;
    for (size_t i = 0; i < n; i++) lower[i] = (char)tolower((unsigned char)s[i]);
    lower[n] = '\0';
    return strstr(lower, "chrome") || strstr(lower, "chromium") ||
           strstr(lower, "dejli-browser");
}

static Window active_window(Display *dpy) {
    Atom net_active = XInternAtom(dpy, "_NET_ACTIVE_WINDOW", False);
    Atom type;
    int fmt;
    unsigned long n, after;
    unsigned char *data = NULL;
    if (XGetWindowProperty(dpy, DefaultRootWindow(dpy), net_active, 0, 1, False,
                           XA_WINDOW, &type, &fmt, &n, &after, &data) == Success &&
        data) {
        Window w = *(Window *)data;
        XFree(data);
        if (w != None) return w;
    }
    Window focus;
    int revert;
    XGetInputFocus(dpy, &focus, &revert);
    return focus;
}

static int browser_focused(Display *dpy, Window w) {
    XClassHint ch;
    if (!XGetClassHint(dpy, w, &ch)) return 0;
    int match = is_browser_class(ch.res_class) || is_browser_class(ch.res_name);
    if (ch.res_name) XFree(ch.res_name);
    if (ch.res_class) XFree(ch.res_class);
    return match;
}

static void wait_released(Display *dpy, KeyCode key) {
    KeyCode watched[3] = {
        key,
        XKeysymToKeycode(dpy, XK_Super_L),
        XKeysymToKeycode(dpy, XK_Super_R),
    };
    char keys[32];
    for (int i = 0; i < 5000; i++) {
        XQueryKeymap(dpy, keys);
        int any = 0;
        for (int j = 0; j < 3; j++) {
            KeyCode kc = watched[j];
            if (kc != 0 && ((keys[kc / 8] >> (kc % 8)) & 1)) any = 1;
        }
        if (!any) return;
        usleep(1000);
    }
}

static void i3_run_command(const char *payload) {
    char path[108] = {0};
    const char *sock = getenv("I3SOCK");
    if (sock && *sock) {
        snprintf(path, sizeof path, "%s", sock);
    } else {
        glob_t g = {0};
        char pattern[64];
        snprintf(pattern, sizeof pattern, "/run/user/%u/i3/ipc-socket.*",
                 (unsigned)getuid());
        if (glob(pattern, 0, NULL, &g) == 0 && g.gl_pathc > 0)
            snprintf(path, sizeof path, "%s", g.gl_pathv[0]);
        globfree(&g);
    }
    if (!*path) return;

    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return;
    struct sockaddr_un addr = {0};
    addr.sun_family = AF_UNIX;
    snprintf(addr.sun_path, sizeof addr.sun_path, "%s", path);
    if (connect(fd, (struct sockaddr *)&addr, sizeof addr) == 0) {
        uint32_t len = (uint32_t)strlen(payload);
        uint32_t type = 0; /* RUN_COMMAND */
        char hdr[14];
        memcpy(hdr, "i3-ipc", 6);
        memcpy(hdr + 6, &len, 4);
        memcpy(hdr + 10, &type, 4);
        ssize_t r = write(fd, hdr, sizeof hdr);
        if (r == (ssize_t)sizeof hdr && write(fd, payload, len) != (ssize_t)len) {
            /* reply is not needed */
        }
    }
    close(fd);
}

int main(int argc, char **argv) {
    if (argc < 2) return 2;
    const char *keyname = argv[1];
    const char *fallback = argc > 2 ? argv[2] : NULL;

    Display *dpy = XOpenDisplay(NULL);
    if (!dpy) return 1;
    Window w = active_window(dpy);
    if (w != None && browser_focused(dpy, w)) {
        KeySym sym = XStringToKeysym(keyname);
        if (sym == NoSymbol) {
            XCloseDisplay(dpy);
            return 2;
        }
        KeyCode ctrl = XKeysymToKeycode(dpy, XK_Control_L);
        KeyCode key = XKeysymToKeycode(dpy, sym);
        wait_released(dpy, key);
        XTestFakeKeyEvent(dpy, ctrl, True, CurrentTime);
        XTestFakeKeyEvent(dpy, key, True, CurrentTime);
        XTestFakeKeyEvent(dpy, key, False, CurrentTime);
        XTestFakeKeyEvent(dpy, ctrl, False, CurrentTime);
        XFlush(dpy);
        XSync(dpy, False);
        XCloseDisplay(dpy);
        return 0;
    }
    XCloseDisplay(dpy);
    if (fallback) i3_run_command(fallback);
    return 0;
}
