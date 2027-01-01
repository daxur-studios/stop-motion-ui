using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

static partial class Window
{
    [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);

    delegate bool Visitor(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool EnumDesktopWindows(IntPtr desktop, Visitor visit, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Visitor visit, IntPtr data);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window, int relation);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
    static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rectangle rect);
    [StructLayout(LayoutKind.Sequential)]
    struct WindowRect { public int left, top, right, bottom; }
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out WindowRect rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point point);
    [DllImport("user32.dll")] static extern IntPtr ChildWindowFromPointEx(IntPtr parent, Point point, int flags);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr window, IntPtr dc, uint flags);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, int msg, int key, int xy);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetClassName(IntPtr window, StringBuilder name, int length);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr window, int msg, int count, StringBuilder text,
        int flags, int timeout, out IntPtr result);

    const int MinClient = 64, Owner = 4, Child = 5, Style = -16, ExStyle = -20, CaptionStyle = 0x00C00000;
    static int pid;
    static IntPtr main;
    static Size size;
#if BATCH
    static string batch, expectedExe;
#endif
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    static void Check(IntPtr window)
    {
        int owner;
        uint thread = GetWindowThreadProcessId(window, out owner);
        if (thread == 0 || owner != pid || !IsWindowVisible(window))
            throw new Exception("Window is outside the captured application or no longer visible.");
        Desktop.Check();
    }

    // Screen bounds are translated to main-client coordinates at the protocol boundary.
    static Rectangle Bounds(IntPtr window)
    {
        Rectangle rect;
        var point = Point.Empty;
        if (!GetClientRect(window, out rect) || !ClientToScreen(window, ref point))
            throw new Exception("Cannot locate window client.");
        return new Rectangle(point, rect.Size);
    }

    static string ClassName(IntPtr window)
    {
        var name = new StringBuilder(256);
        GetClassName(window, name, name.Capacity);
        return name.ToString();
    }

    static bool Button(IntPtr window)
    {
        var name = ClassName(window);
        return name.Equals("Button", StringComparison.OrdinalIgnoreCase) ||
            name.StartsWith("WindowsForms10.BUTTON.", StringComparison.OrdinalIgnoreCase);
    }

    static bool Helper(IntPtr window, Rectangle client)
    {
        // Only unowned, frameless surfaces reach the helper checks.
        const int ToolWindow = 0x80, NoActivate = 0x08000000, AppWindow = 0x40000;
        int style = GetWindowLong(window, Style);
        if (style == 0 || (style & CaptionStyle) != 0) return false;
        int flags = GetWindowLong(window, ExStyle);
        // This input overlay can have a child. Match the class and popup styles, never the title.
        const int Popup = unchecked((int)0x80000000), Topmost = 8, Transparent = 0x20, Layered = 0x80000;
        const int Overlay = NoActivate | Topmost | Transparent | Layered;
        if ((style & Popup) != 0 && (flags & (Overlay | AppWindow)) == Overlay &&
            ClassName(window) == "UAC Input Indicator") return true;
        if (GetWindow(window, Child) != IntPtr.Zero) return false;
        if (client.Width < MinClient || client.Height < MinClient) return true;
        return (flags & (ToolWindow | NoActivate | AppWindow)) == (ToolWindow | NoActivate);
    }

    static string Describe(IntPtr window)
    {
        Rectangle client;
        GetClientRect(window, out client);
        return String.Format("{0} {1}x{2} style={3:X8} ex={4:X8}", ClassName(window),
            client.Width, client.Height, GetWindowLong(window, Style), GetWindowLong(window, ExStyle));
    }

    static string Caption(IntPtr window)
    {
        var text = new StringBuilder(1024);
        IntPtr result;
        const int GetText = 13, AbortIfHung = 2;
        return SendMessageTimeout(window, GetText, text.Capacity, text, AbortIfHung, 250, out result)
            == IntPtr.Zero ? "" : text.ToString();
    }

    static IntPtr Current()
    {
        Desktop.Check();
#if BATCH
        if (batch == null)
        {
            pid = Desktop.Follow(expectedExe);
            if (pid == 0) return IntPtr.Zero;
        }
#endif
        popups.Clear();
        var roots = new List<IntPtr>();
        var dialogs = new List<IntPtr>();
        var zeroSizeOwners = new HashSet<IntPtr>();
        if (!EnumDesktopWindows(Desktop.Handle, delegate(IntPtr h, IntPtr unused) {
            int process;
            if (GetWindowThreadProcessId(h, out process) == 0 || process != pid) return true;
            // An empty owner can have the visible flag. Check both outer dimensions independently.
            WindowRect rect;
            if (GetWindow(h, Owner) == IntPtr.Zero && GetWindowRect(h, out rect) &&
                rect.left == rect.right && rect.top == rect.bottom)
            {
                zeroSizeOwners.Add(h);
                return true;
            }
            if (!IsWindowVisible(h)) return true;
            if (ClassName(h) == "#32768")
            {
                popups.Add(h);
                return true;
            }
            Rectangle client;
            if (GetClientRect(h, out client) && client.Width > 0 && client.Height > 0)
            {
                if (GetWindow(h, Owner) != IntPtr.Zero) dialogs.Add(h);
                else if (!Helper(h, client)) roots.Add(h);
            }
            return true;
        }, IntPtr.Zero) && main != IntPtr.Zero) throw new Exception("Cannot enumerate private desktop.");
        // Enumeration order is unspecified. Only use owners seen in this process on this desktop.
        for (int i = dialogs.Count - 1; i >= 0; i--)
        {
            var form = dialogs[i];
            if (!zeroSizeOwners.Contains(GetWindow(form, Owner)) ||
                (GetWindowLong(form, Style) & CaptionStyle) != CaptionStyle || ClassName(form) == "#32770") continue;
            roots.Add(form);
            dialogs.RemoveAt(i);
        }
        if (roots.Count == 0 && main == IntPtr.Zero) return IntPtr.Zero;
        if (roots.Count != 1 || (main != IntPtr.Zero && roots[0] != main))
            throw new Exception("Expected a single stable main window. Candidates: " +
                String.Join(", ", roots.ConvertAll(Describe)));
        // PrintWindow paints in the app's units. Match them for bounds, OCR and
        // input too, including when a DPI-aware folder launches a legacy app.
        if (main == IntPtr.Zero)
        {
            try
            {
                if (SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(roots[0])) == IntPtr.Zero)
                    throw new Exception("Cannot match the application DPI context.");
            }
            catch (EntryPointNotFoundException) { /* Older Windows uses the process default. */ }
        }
        main = roots[0];
        Check(main);
        if (dialogs.Count == 0) return main;
        if (dialogs.Count != 1 || GetWindow(dialogs[0], Owner) != main)
            throw new Exception("Only one owned dialog is supported.");
        Check(dialogs[0]);
        return dialogs[0];
    }

    static void Paint(Bitmap frame, IntPtr window, Point offset)
    {
        Check(window);
        var bounds = Bounds(window);
        using (var image = new Bitmap(bounds.Width, bounds.Height, PixelFormat.Format24bppRgb))
        using (var g = Graphics.FromImage(image))
        using (var canvas = Graphics.FromImage(frame))
        {
            var dc = g.GetHdc();
            try { if (!PrintWindow(window, dc, 1)) throw new Exception("PrintWindow failed."); }
            finally { g.ReleaseHdc(dc); }
            canvas.DrawImageUnscaled(image, offset);
            if (window != main)
                canvas.DrawRectangle(Pens.DimGray, offset.X-1, offset.Y-1, image.Width+1, image.Height+1);
        }
    }

    static object Look()
    {
        var current = Current();
        if (current == IntPtr.Zero) return new { waiting = true };
        var area = Bounds(main);
        if (area.Width < MinClient || area.Height < MinClient || area.Width > 4096 || area.Height > 4096)
            throw new Exception("Expected a client between 64 and 4096 pixels on each axis.");
        if (size.IsEmpty) size = area.Size;
        if (area.Size != size) throw new Exception("Window resized during capture.");
        var controls = new List<object>();
        EnumChildWindows(current, delegate(IntPtr h, IntPtr unused) {
            int owner;
            GetWindowThreadProcessId(h, out owner);
            if (owner != pid || !IsWindowVisible(h)) return true;
            var text = Caption(h);
            if (text.Length == 0) return true;
            var box = Bounds(h);
            controls.Add(new { text, button = Button(h), enabled = IsWindowEnabled(h),
                x = box.Left - area.Left + box.Width/2, y = box.Top - area.Top + box.Height/2 });
            return true;
        }, IntPtr.Zero);
        var chain = MenuChain(current, area);
        var menus = new List<object>();
        // Capture only the app and its verified menus, never the desktop behind them.
        var image = area;
        foreach (var level in chain)
        {
            var bounds = level.bounds;
            image = Rectangle.Union(image, bounds);
            if (bounds.Width <= 0 || bounds.Height <= 0 || image.Width <= 0 || image.Height <= 0 ||
                image.Width > 4096 || image.Height > 4096)
                throw new Exception("Application and menu exceed the 4096 pixel capture limit.");
        }
        var origin = area.Location - (Size)image.Location;
        var capture = new { left = origin.X, top = origin.Y, width = image.Width, height = image.Height };
        using (var frame = new Bitmap(image.Width + image.Width%2, image.Height + image.Height%2))
        {
            if (image != area)
                using (var g = Graphics.FromImage(frame)) g.Clear(Color.FromArgb(24, 36, 52));
            Paint(frame, main, origin);
#if OCR
            Ocr.Region = new Rectangle(Point.Empty, size);
#endif
            if (current != main)
            {
                var dialog = Bounds(current);
                if (!area.Contains(dialog)) throw new Exception("Dialog extends outside captured client.");
                var offset = dialog.Location - (Size)image.Location;
                Paint(frame, current, offset);
#if OCR
                Ocr.Region = new Rectangle(offset, dialog.Size);
#endif
            }
            foreach (var level in chain) menus.Add(PaintMenu(frame, current, area, image, level));
            inspectedChain = Identity(chain);
            frame.Save("frame.png", ImageFormat.Png);
        }
        Desktop.Check();
        return new { pid, menus, chainId = inspectedChain, capture, width = size.Width, height = size.Height, dialog = current != main,
            title = Caption(current), controls, window = current.ToInt64() };
    }

    static void Click(long expected, int x, int y, string label, string action)
    {
        var window = Current();
        if (window == IntPtr.Zero || window.ToInt64() != expected || Bounds(main).Size != size)
            throw new Exception("Window changed before input.");
        if (action == "menu" || action == "submenu")
        {
            ChooseMenu(window, label, new Point(x, y), action == "submenu");
            return;
        }
        if (popups.Count != 0) throw new Exception("Select an open menu by caption.");
        var point = Bounds(main).Location + new Size(x,y);
        Point local;
        while (true)
        {
            Check(window);
            var rect = Bounds(window);
            if (!rect.Contains(point) || !IsWindowEnabled(window))
                throw new Exception("Point outside the active client or control disabled.");
            local = point - (Size)rect.Location;
            var child = ChildWindowFromPointEx(window, local, 1); // skip invisible children
            if (child == IntPtr.Zero || child == window) break;
            window = child;
        }
        bool button = Button(window);
        if (label != null && (!button || Caption(window) != label))
            throw new Exception("Button changed or is obscured.");
        Check(window);
        // Button proxies may inject global input. Send Space to the button HWND only.
        int xy = local.X | (local.Y << 16);
        bool sent = action == "right"
            ? PostMessage(window, 0x204, 2, xy) && PostMessage(window, 0x205, 0, xy)
            : button
            ? PostMessage(window, 0x100, 0x20, 0x00390001) && PostMessage(window, 0x101, 0x20, unchecked((int)0xC0390001))
            : PostMessage(window, 0x201, 1, xy) && PostMessage(window, 0x202, 0, xy);
        if (!sent) throw new Exception("Window rejected input.");
    }

    static void Run(string[] args)
    {
#if BATCH
        batch = args[3];
        expectedExe = args[4];
#endif
        pid = Desktop.Launch(args[0], args[1], args[2], args.Length == 5);
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            if (line == "look") Console.WriteLine(Json.Serialize(Look()));
#if OCR
            else if (line == "ocr") Console.WriteLine(Json.Serialize(Ocr.Read()));
#endif
            else
            {
                var parts = line.Split(' ');
                var label = parts.Length == 5 ? Encoding.UTF8.GetString(Convert.FromBase64String(parts[4])) : null;
                Click(long.Parse(parts[0]), int.Parse(parts[1]), int.Parse(parts[2]), label, parts[3]);
#if BATCH
                if (batch != null && parts[3] == "click" && label == System.IO.Path.GetFileName(batch))
                {
                    Desktop.RunBatch(batch);
                    batch = null;
                    main = IntPtr.Zero;
                    size = Size.Empty;
                }
#endif
                Console.WriteLine("{}");
            }
        }
    }

    [STAThread] static int Main(string[] args)
    {
        SetProcessDPIAware();
#if BATCH
        if (args[0] == "--folder")
        {
            try { return Folder.Show(args[1], args[2], args[3]); }
            catch (Exception) { return 1; } // Never show a crash dialog on a failed folder read.
        }
#endif
        Console.OutputEncoding = new UTF8Encoding(false);
        // Use a fresh thread without any windows or hooks for SetThreadDesktop.
        int code = 0;
        var thread = new Thread(delegate() {
            try { Run(args); }
            catch (Exception e) { Console.WriteLine(Json.Serialize(new { error = e.Message })); code = 1; }
        });
        thread.Start();
        thread.Join();
        return code;
    }
}
