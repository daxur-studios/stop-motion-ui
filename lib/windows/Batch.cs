using System;
using System.IO;
using System.Text;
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
        if (!Exited(app.process, "folder view", app.processId, 5000))
            throw new Exception("The folder did not exit after batch selection.");
        if (!GetExitCodeProcess(app.process, out code))
            throw Failure("folder view", "GetExitCodeProcess", app.processId);
        if (code != Folder.Selected)
            throw new Exception("The folder did not confirm the batch selection.");
        CloseHandle(app.process);
        app = new ProcessInfo();
        string cmd = Path.Combine(Environment.SystemDirectory, "cmd.exe");
        // Use a local working directory and the validated basename, never a free-form command.
        shell = Start(cmd, "cmd.exe /d /v:off /s /c \"\".\\" + Path.GetFileName(file) + "\"\"",
            Path.GetDirectoryName(file), "batch interpreter");
    }

    public static int Follow(string expected)
    {
        Check();
        uint code;
        if (Exited(shell.process, "batch interpreter", shell.processId))
        {
            if (!GetExitCodeProcess(shell.process, out code))
                throw Failure("batch interpreter", "GetExitCodeProcess", shell.processId);
            if (code != 0) throw new Exception("Batch failed with exit code " + code + ".");
        }
        // A short-lived cmd.exe can exit before its child paints. Only inspect this job.
        const int BasicProcessIdList = 3, QueryLimitedInformation = 0x1000, Synchronize = 0x100000;
        var list = new byte[8 + 256 * IntPtr.Size];
        if (!QueryInformationJobObject(job, BasicProcessIdList, list, list.Length, IntPtr.Zero))
            throw Failure("batch discovery", "QueryInformationJobObject");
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
                var error = Failure("batch child", "OpenProcess", id);
                if (error.NativeErrorCode == 87) continue; // exited during enumeration
                throw error;
            }
            try
            {
                bool member;
                if (!IsProcessInJob(handle, job, out member)) throw Failure("batch child", "IsProcessInJob", id);
                if (!member) throw new Exception("Process outside the private batch job.");
                if (Exited(handle, "batch child", id)) continue;
                var path = new StringBuilder(32768);
                int length = path.Capacity;
                if (!QueryFullProcessImageName(handle, 0, path, ref length))
                {
                    // A short-lived helper can exit between the liveness check and the
                    // image query. Only skip a confirmed exit on this same process handle.
                    var error = Failure("batch child", "QueryFullProcessImageName", id);
                    if (error.NativeErrorCode == 5 && Exited(handle, "batch child", id, 50)) continue;
                    throw error;
                }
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
