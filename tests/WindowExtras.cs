using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Compiled only into the test copy of Parcel. Called after its inactive-desktop check.
static class WindowExtras
{
    const string Indicator = "UAC Input Indicator";
    const uint Popup = 0x90000000, IndicatorStyle = 0x96000000, Overlay = 0x08080028;
    static readonly IntPtr Instance = Marshal.GetHINSTANCE(typeof(WindowExtras).Module);
    delegate IntPtr Procedure(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    static readonly Procedure DefaultProc = DefWindowProc;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WindowClass
    {
        public uint style;
        public Procedure procedure;
        public int classExtra, windowExtra;
        public IntPtr instance, icon, cursor, brush, menu;
        public string name;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr DefWindowProc(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern ushort RegisterClass(ref WindowClass value);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateWindowEx(uint flags, string name, string title, uint style, int x, int y,
        int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr param);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)]
    static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window, int relation);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);

    static IntPtr Add(string name, int width, int height, uint style, uint flags, IntPtr parent)
    {
        var window = CreateWindowEx(flags, name, "", style, 0, 0, width, height, parent,
            IntPtr.Zero, Instance, IntPtr.Zero);
        if (window == IntPtr.Zero) throw new Win32Exception();
        return window;
    }

    static void WithChild(string name, uint flags)
    {
        var root = Add(name, 50, 50, IndicatorStyle, flags, IntPtr.Zero);
        Add("STATIC", 10, 10, 0x50000000, 0, root); // WS_CHILD | WS_VISIBLE
    }

    public static void Install(Form form, string scenario)
    {
        if (scenario.StartsWith("owner-"))
        {
            // Attach before the form becomes visible, so no unowned frame can pass by accident.
            form.Load += delegate {
                const uint HiddenPopup = 0x80000000;
                var parent = scenario == "owner-chain" ? Add("STATIC", 0, 0, HiddenPopup, 0, IntPtr.Zero) : IntPtr.Zero;
                bool visible = scenario.StartsWith("owner-visible");
                var owner = Add("STATIC", scenario.EndsWith("-wide") ? 120 : 0, 0,
                    visible ? Popup : HiddenPopup, 0, parent);
                SetWindowLongPtr(form.Handle, -8, owner);
                if (GetWindow(form.Handle, 4) != owner || IsWindowVisible(owner) != visible) Environment.Exit(3);
                if (scenario.EndsWith("-duplicate")) Add("STATIC", 240, 120, Popup | 0x00C00000, 0, owner);
            };
            return;
        }
        var value = new WindowClass { name = Indicator, instance = Instance, procedure = DefaultProc };
        if (RegisterClass(ref value) == 0) throw new Win32Exception();
        Add("STATIC", 20, 20, Popup, 0, IntPtr.Zero);
        Add("STATIC", 120, 90, Popup, 0x08000080, IntPtr.Zero);
        WithChild(Indicator, Overlay);
        form.Shown += delegate {
            if (scenario == "second") Add("STATIC", 64, 64, Popup, 0, IntPtr.Zero);
            if (scenario == "other-class") WithChild("STATIC", Overlay);
            if (scenario == "other-style") WithChild(Indicator, 0);
        };
    }
}
