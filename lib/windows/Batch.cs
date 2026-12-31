using System;
using System.IO;
using System.Text;
using System.ComponentModel;
using System.Runtime.InteropServices;

static partial class Desktop
{
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool QueryInformationJobObject(IntPtr job, int kind, [Out] byte[] result, int size, IntPtr written);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern IntPtr OpenProcess(int access, bool inherit, int pid);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool member);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool QueryFullProcessImageName(IntPtr process, int flags, StringBuilder path, ref int length);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
    [DllImport("kernel32.dll")] static extern int GetCurrentProcessId();

    static ProcessInfo shell;

    public static void RunBatch(string file)
    {
        uint code;
        // The private browser exits with this code only on the configured file button.
        if (WaitForSingleObject(app.process, 5000) != 0 ||
            !GetExitCodeProcess(app.process, out code) || code != Folder.Selected)
            throw new Exception("The folder did not confirm the batch selection.");
        CloseHandle(app.process);
        app = new ProcessInfo();
        string cmd = Path.Combine(Environment.SystemDirectory, "cmd.exe");
        // Use a local working directory and the validated basename, never a free-form command.
        shell = Start(cmd, "cmd.exe /d /v:off /s /c \"\".\\" + Path.GetFileName(file) + "\"\"",
            Path.GetDirectoryName(file));
    }

    public static int Follow(string expected)
    {
        Check();
        uint code;
        if (WaitForSingleObject(shell.process, 0) == 0)
        {
            if (!GetExitCodeProcess(shell.process, out code)) throw new Win32Exception();
            if (code != 0) throw new Exception("Batch failed with exit code " + code + ".");
        }
        // A short-lived cmd.exe can exit before its child paints. Only inspect this job.
        const int BasicProcessIdList = 3, QueryLimitedInformation = 0x1000, Synchronize = 0x100000;
        var list = new byte[8 + 256 * IntPtr.Size];
        if (!QueryInformationJobObject(job, BasicProcessIdList, list, list.Length, IntPtr.Zero))
            throw new Win32Exception();
        int count = BitConverter.ToInt32(list, 4);
        if (count != BitConverter.ToInt32(list, 0)) throw new Exception("Incomplete batch process list.");
        bool found = false;
        for (int i = 0; i < count; i++)
        {
            int id = BitConverter.ToInt32(list, 8 + i * IntPtr.Size);
            if (id == GetCurrentProcessId() || id == shell.processId) continue;
            if (id == app.processId) { found = true; continue; }
            var handle = OpenProcess(QueryLimitedInformation | Synchronize, false, id);
            if (handle == IntPtr.Zero)
            {
                if (Marshal.GetLastWin32Error() == 87) continue; // exited during enumeration
                throw new Win32Exception();
            }
            try
            {
                bool member;
                if (!IsProcessInJob(handle, job, out member) || !member)
                    throw new Exception("Process outside the private batch job.");
                if (WaitForSingleObject(handle, 0) == 0) continue;
                var path = new StringBuilder(32768);
                int length = path.Capacity;
                if (!QueryFullProcessImageName(handle, 0, path, ref length)) throw new Win32Exception();
                if (!expected.Equals(path.ToString(), StringComparison.OrdinalIgnoreCase)) continue;
                if (app.process != IntPtr.Zero) throw new Exception("Multiple matching batch applications.");
                app = new ProcessInfo { process = handle, processId = id };
                handle = IntPtr.Zero;
                found = true;
            }
            finally { if (handle != IntPtr.Zero) CloseHandle(handle); }
        }
        if (!found && (app.process != IntPtr.Zero || count == 1))
            throw new Exception("Batch ended without the expected application.");
        return app.processId;
    }
}
