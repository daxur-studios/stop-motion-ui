using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static partial class Window
{
    static readonly List<IntPtr> popups = new List<IntPtr>();
    static string inspectedChain;
    const int ByPosition = 0x400, Disabled = 3, Highlight = 0x80, Separator = 0x800;
    [StructLayout(LayoutKind.Sequential)]
    struct MenuBarInfo { public int size; public WindowRect rect; public IntPtr menu, window; public int flags; }

    [DllImport("user32.dll")] static extern bool GetMenuBarInfo(IntPtr window, int obj, int item, ref MenuBarInfo info);
    [DllImport("user32.dll")] static extern IntPtr GetSubMenu(IntPtr menu, int pos);
    [DllImport("user32.dll")] static extern int GetMenuItemCount(IntPtr menu);
    [DllImport("user32.dll")] static extern bool GetMenuItemRect(IntPtr window, IntPtr menu, int i, out WindowRect rect);
    [DllImport("user32.dll")] static extern uint GetMenuState(IntPtr menu, int pos, int flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetMenuString(IntPtr menu, int pos, StringBuilder text, int length, int flags);

    static IntPtr MenuHandle(IntPtr current, IntPtr popup)
    {
        Check(popup);
        int process;
        var info = new MenuBarInfo { size = Marshal.SizeOf(typeof(MenuBarInfo)) };
        if (GetWindowThreadProcessId(popup, out process) != GetWindowThreadProcessId(current, out process) ||
            !GetMenuBarInfo(popup, -4, 0, ref info) || info.menu == IntPtr.Zero)
            throw new Exception("Expected a native context menu on the application thread.");
        return info.menu;
    }

    sealed class Item
    {
        public string text;
        public bool enabled, submenu;
        internal IntPtr child;
        public int x, y;
        internal int position;
        internal bool highlighted;
    }

    static List<Item> Items(IntPtr handle, Rectangle area)
    {
        var items = new List<Item>();
        int count = GetMenuItemCount(handle);
        if (count < 1 || count > 128) throw new Exception("Unsupported menu length.");
        for (int i = 0; i < count; i++)
        {
            uint state = GetMenuState(handle, i, ByPosition);
            if (state == uint.MaxValue) throw new Exception("Menu changed during inspection.");
            // Submenu state packs the child count into the high byte.
            var child = GetSubMenu(handle, i);
            if (child == IntPtr.Zero && (state & Separator) != 0) continue;
            var text = new StringBuilder(512);
            WindowRect r;
            int n = GetMenuString(handle, i, text, text.Capacity, ByPosition);
            if (n == 0 || n == text.Capacity - 1 || !GetMenuItemRect(IntPtr.Zero, handle, i, out r))
                throw new Exception("Cannot read native menu item.");
            items.Add(new Item {
                text = text.ToString(), position = i, enabled = (state & Disabled) == 0,
                child = child, submenu = child != IntPtr.Zero,
                highlighted = (state & Highlight) != 0,
                x = r.left + (r.right - r.left)/2 - area.Left,
                y = r.top + (r.bottom - r.top)/2 - area.Top
            });
        }
        return items;
    }

    sealed class Level
    {
        internal IntPtr window, handle;
        internal Rectangle bounds;
        internal List<Item> entries;
        internal Level next;
        internal string parent;
    }

    // Reconstruct the native chain from HMENU links, independent of screen position
    // or window enumeration order. Unrelated popups must never become input targets.
    static List<Level> MenuChain(IntPtr current, Rectangle area)
    {
        var levels = new Dictionary<IntPtr, Level>();
        foreach (var window in popups)
        {
            var handle = MenuHandle(current, window);
            if (levels.ContainsKey(handle)) throw new Exception("Duplicate native popup.");
            levels.Add(handle, new Level { window = window, handle = handle,
                bounds = Bounds(window), entries = Items(handle, area) });
        }
        foreach (var level in levels.Values)
        {
            foreach (var item in level.entries)
            {
                Level child;
                if (!item.submenu || !levels.TryGetValue(item.child, out child)) continue;
                if (level.next != null || child.parent != null || !item.enabled)
                    throw new Exception("Ambiguous native submenu.");
                level.next = child;
                child.parent = item.text;
            }
        }
        var chain = new List<Level>();
        foreach (var root in levels.Values)
        {
            if (root.parent != null) continue;
            if (chain.Count != 0) throw new Exception("Unrelated native popups.");
            for (var level = root; level != null; level = level.next) chain.Add(level);
        }
        if (chain.Count != levels.Count) throw new Exception("Invalid native menu chain.");
        return chain;
    }

    static string Identity(List<Level> chain)
    {
        return String.Join("/", chain.ConvertAll(m => m.window.ToString() + ":" + m.handle.ToString()));
    }

    static object PaintMenu(Bitmap frame, IntPtr current, Rectangle area, Rectangle image, Level level)
    {
        var rect = level.bounds;
        rect.Offset(-area.X, -area.Y);
        var items = level.entries;
        if (items.Count == 0 || items.Exists(item => !rect.Contains(item.x, item.y)))
            throw new Exception("Menu item outside the popup.");
        var location = level.bounds.Location - (Size)image.Location;
        Paint(frame, level.window, location);
        if (Bounds(level.window) != level.bounds || MenuHandle(current, level.window) != level.handle)
            throw new Exception("Menu changed during capture.");
#if OCR
        Ocr.Region = new Rectangle(location, rect.Size);
#endif
        return new { x = rect.X, y = rect.Y, width = rect.Width, height = rect.Height, level.parent, items };
    }

    // Right opens a verified branch. Only Enter on a verified leaf can invoke a command.
    static void ChooseMenu(IntPtr current, string label, Point point, bool submenu)
    {
        for (int step = 0; ; step++)
        {
            if (Current() != current) throw new Exception("Window changed before selection.");
            var chain = MenuChain(current, Bounds(main));
            if (chain.Count == 0 || Identity(chain) != inspectedChain)
                throw new Exception("Menu changed before selection.");
            var active = chain[chain.Count - 1];
            var items = active.entries;
            var matches = items.FindAll(item => item.text == label);
            if (matches.Count != 1 || !matches[0].enabled || matches[0].submenu != submenu ||
                matches[0].x != point.X || matches[0].y != point.Y)
                throw new Exception("Expected one unchanged, enabled menu item of the requested type.");
            var selected = items.Find(item => item.highlighted);
            bool reached = selected == matches[0];
            if (!reached && step >= items.Count) throw new Exception("Cannot highlight menu item.");
            int key = !reached ? 40 : submenu ? 39 : 13;
            Check(active.window);
            if (!PostMessage(active.window, 0x100, key, 1))
                throw new Exception("Menu rejected keyboard navigation.");
            if (reached) return;
            for (int wait = 0; ; wait++)
            {
                Thread.Sleep(15);
                if (MenuHandle(current, active.window) != active.handle || wait == 40)
                    throw new Exception("Menu did not advance safely.");
                var next = Items(active.handle, Bounds(main)).Find(item => item.highlighted);
                if (next != null && (selected == null || next.position != selected.position)) break;
            }
        }
    }
}
