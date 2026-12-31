using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;

// One short-lived console worker owns exactly one desktop and one application tree.
// No desktop switch, inherited handles, elevation or attachment to existing apps.
static partial class Desktop
{
    static readonly string Name = "StopMotion-" + Guid.NewGuid().ToString("N");

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct StartupInfo
    {
        public int size;
        public string reserved, desktop, title;
        public int x, y, width, height, columns, rows, fill, flags;
        public short show, reservedSize;
        public IntPtr reservedData, input, output, error;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct ProcessInfo
    {
        public IntPtr process, thread;
        public int processId, threadId;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct ExtendedLimits
    {
        public long processTime, jobTime;
        public uint flags;
        public UIntPtr minWorkingSet, maxWorkingSet;
        public uint activeProcesses;
        public UIntPtr affinity;
        public uint priority, scheduling;
        public ulong reads, writes, other, readBytes, writeBytes, otherBytes;
        public UIntPtr processMemory, jobMemory, peakProcess, peakJob;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateDesktop(string name, IntPtr device, IntPtr mode, int flags, int access, IntPtr security);
    [DllImport("user32.dll", SetLastError = true)] static extern bool SetThreadDesktop(IntPtr desktop);
    [DllImport("user32.dll")] static extern IntPtr GetThreadDesktop(uint id);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern bool GetUserObjectInformation(IntPtr obj, int index, StringBuilder value, int size, out int needed);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern bool GetUserObjectInformation(IntPtr obj, int index, out int value, int size, out int needed);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetInformationJobObject(IntPtr job, int kind, ref ExtendedLimits limits, int size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool CreateProcess(string exe, StringBuilder command, IntPtr processSecurity, IntPtr threadSecurity,
        bool inherit, int flags, IntPtr environment, string cwd, ref StartupInfo startup, out ProcessInfo result);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle, int milliseconds);

    static ProcessInfo app;
    static IntPtr job;

    public static void Check()
    {
        CheckDesktop(Name);
        if (app.process != IntPtr.Zero && WaitForSingleObject(app.process, 0) != 258)
            throw new Exception("Application exited. A fresh, single-process GUI application is required.");
    }

    public static void CheckDesktop(string name)
    {
        const int UoiName = 2, UoiIo = 6;
        var actual = new StringBuilder(256);
        int needed, active;
        var desktop = GetThreadDesktop(GetCurrentThreadId());
        if (desktop == IntPtr.Zero ||
            !GetUserObjectInformation(desktop, UoiName, actual, actual.Capacity * 2, out needed) ||
            !name.StartsWith("StopMotion-", StringComparison.Ordinal) || actual.ToString() != name ||
            !GetUserObjectInformation(desktop, UoiIo, out active, sizeof(int), out needed) || active != 0)
            throw new Exception("Expected the private inactive desktop. Stopping without foreground input.");
    }

    public static IntPtr Handle { get; private set; }

    public static int Launch(string exe, string command, string cwd, bool folder)
    {
        // Give the worker the only job handle. Windows closes it at process exit,
        // including a timeout, broken pipe or crash. Children inherit membership.
        const uint KillOnJobClose = 0x2000;
        var limits = new ExtendedLimits { flags = KillOnJobClose };
        job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero ||
            !SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(limits)) ||
            !AssignProcessToJobObject(job, GetCurrentProcess()))
            throw new Win32Exception();

        const int ReadObjects = 1, CreateWindow = 2, Enumerate = 64, WriteObjects = 128;
        var desktop = CreateDesktop(Name, IntPtr.Zero, IntPtr.Zero, 0,
            ReadObjects | CreateWindow | Enumerate | WriteObjects, IntPtr.Zero);
        if (desktop == IntPtr.Zero || !SetThreadDesktop(desktop)) throw new Win32Exception();
        Handle = desktop;
        app = Start(exe, folder ? command + " " + Name : command, cwd);
        return app.processId;
    }

    static ProcessInfo Start(string exe, string command, string cwd)
    {
        Check();
        ProcessInfo process;
        const int CreateNoWindow = 0x08000000;
        var startup = new StartupInfo { size = Marshal.SizeOf(typeof(StartupInfo)), desktop = Name };
        if (!CreateProcess(exe, new StringBuilder(command), IntPtr.Zero, IntPtr.Zero,
            false, CreateNoWindow, IntPtr.Zero, cwd, ref startup, out process))
            throw new Win32Exception();
        CloseHandle(process.thread);
        return process;
    }
}
