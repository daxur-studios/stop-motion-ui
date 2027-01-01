using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static partial class Window
{
    static IntPtr popup;
    const int ByPosition = 0x400, Disabled = 3, Submenu = 0x10, Highlight = 0x80, Separator = 0x800;
    [StructLayout(LayoutKind.Sequential)]
    struct MenuBarInfo { public int size; public WindowRect rect; public IntPtr menu, window; public int flags; }

    [DllImport("user32.dll")] static extern bool GetMenuBarInfo(IntPtr window, int obj, int item, ref MenuBarInfo info);
    [DllImport("user32.dll")] static extern int GetMenuItemCount(IntPtr menu);
    [DllImport("user32.dll")] static extern bool GetMenuItemRect(IntPtr window, IntPtr menu, int i, out WindowRect rect);
    [DllImport("user32.dll")] static extern uint GetMenuState(IntPtr menu, int pos, int flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetMenuString(IntPtr menu, int pos, StringBuilder text, int length, int flags);

    static IntPtr ActiveMenu(IntPtr current)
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
        public bool enabled;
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
            if ((state & Separator) != 0) continue;
            var text = new StringBuilder(512);
            WindowRect r;
            int n = GetMenuString(handle, i, text, text.Capacity, ByPosition);
            if (n == 0 || n == text.Capacity - 1 || !GetMenuItemRect(IntPtr.Zero, handle, i, out r))
                throw new Exception("Cannot read native menu item.");
            items.Add(new Item {
                text = text.ToString(), position = i, enabled = (state & (Disabled | Submenu)) == 0,
                highlighted = (state & Highlight) != 0,
                x = r.left + (r.right - r.left)/2 - area.Left,
                y = r.top + (r.bottom - r.top)/2 - area.Top
            });
        }
        return items;
    }

    static object PaintMenu(Bitmap frame, IntPtr current, Rectangle area, Rectangle image)
    {
        var handle = ActiveMenu(current);
        var measured = Bounds(popup);
        var rect = measured;
        if (!image.Contains(rect)) throw new Exception("Menu moved during capture.");
        rect.Offset(-area.X, -area.Y);
        var items = Items(handle, area);
        if (items.Count == 0 || items.Exists(item => !rect.Contains(item.x, item.y)))
            throw new Exception("Menu item outside the popup.");
        var location = measured.Location - (Size)image.Location;
        Paint(frame, popup, location);
        if (Bounds(popup) != measured)
            throw new Exception("Menu moved during capture.");
#if OCR
        Ocr.Region = new Rectangle(location, rect.Size);
#endif
        return new { x = rect.X, y = rect.Y, width = rect.Width, height = rect.Height, items };
    }

    // The native menu loop may use the physical cursor for posted mouse events.
    // Navigate only the popup, verifying the actual highlight before Enter.
    static void ChooseMenu(IntPtr current, string label, Point point)
    {
        var expected = popup;
        var handle = ActiveMenu(current);
        for (int step = 0; ; step++)
        {
            if (Current() != current || popup != expected || ActiveMenu(current) != handle)
                throw new Exception("Menu changed before selection.");
            var items = Items(handle, Bounds(main));
            var matches = items.FindAll(item => item.text == label);
            if (matches.Count != 1 || !matches[0].enabled || matches[0].x != point.X || matches[0].y != point.Y)
                throw new Exception("Expected one unchanged, enabled menu command.");
            var selected = items.Find(item => item.highlighted);
            bool enter = selected == matches[0];
            if (!enter && step >= items.Count) throw new Exception("Cannot highlight menu command.");
            Check(popup);
            if (!PostMessage(popup, 0x100, enter ? 13 : 40, 1))
                throw new Exception("Menu rejected keyboard navigation.");
            if (enter) return;
            for (int wait = 0; ; wait++)
            {
                Thread.Sleep(15);
                if (ActiveMenu(current) != handle || wait == 40)
                    throw new Exception("Menu did not advance safely.");
                var next = Items(handle, Bounds(main)).Find(item => item.highlighted);
                if (next != null && (selected == null || next.position != selected.position)) break;
            }
        }
    }
}
