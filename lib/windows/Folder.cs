using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;

// A private file view. No Explorer process, file associations or shell extensions.
static class Folder
{
    public const int Selected = 42;
    static readonly Color Ink = Color.FromArgb(32, 44, 61), Muted = Color.FromArgb(85, 101, 122);
    static readonly Color Paper = Color.FromArgb(246, 248, 251);

    static Label Label(Form form, string text, int x, int y, int width, int height, int size, Color ink)
    {
        var label = new Label { Text = text, UseMnemonic = false, AutoEllipsis = true,
            Bounds = new Rectangle(x, y, width, height), TextAlign = ContentAlignment.MiddleLeft,
            Font = new Font("Segoe UI", size, GraphicsUnit.Pixel), ForeColor = ink };
        form.Controls.Add(label);
        return label;
    }

    static void Page(Form form, DirectoryInfo dir, string trail, string[] parts, int index)
    {
        while (form.Controls.Count > 0) form.Controls[0].Dispose();
        string next = parts[index];
        bool final = index == parts.Length - 1;
        var items = dir.EnumerateFileSystemInfos().Where(f =>
            f is DirectoryInfo || f.Extension.Equals(".bat", StringComparison.OrdinalIgnoreCase) ||
            f.Extension.Equals(".cmd", StringComparison.OrdinalIgnoreCase))
            .OrderBy(f => f is DirectoryInfo ? 0 : 1).ThenBy(f => f.Name, StringComparer.OrdinalIgnoreCase).ToList();
        int selected = items.FindIndex(f => f.Name == next && (f is FileInfo) == final);
        if (selected < 0) throw new IOException("Missing folder entry.");
        form.Text = dir.Name;
        Label(form, "Local files", 30, 12, 150, 42, 22, Ink);
        Label(form, "Folders and batch files", 740, 12, 210, 42, 15, Muted);
        var bar = Label(form, "    " + trail, 30, 65, 900, 44, 18, Ink);
        bar.BackColor = Paper;
        Label(form, "Name", 82, 124, 350, 35, 15, Muted);
        Label(form, "Date modified", 513, 124, 200, 35, 15, Muted);
        Label(form, "Type", 739, 124, 180, 35, 15, Muted);
        int first = Math.Max(0, selected - 6);
        for (int i = first; i < Math.Min(first + 7, items.Count); i++)
        {
            var item = items[i];
            int y = 164 + (i - first) * 46;
            bool folder = item is DirectoryInfo;
            var icon = Label(form, folder ? "" : "\uE756", 42, y, 36, 42, 22, Color.SteelBlue);
            if (folder) icon.Paint += delegate(object sender, PaintEventArgs e) {
                e.Graphics.FillRectangle(Brushes.Goldenrod, 3, 11, 10, 4);
                e.Graphics.FillRectangle(Brushes.Goldenrod, 3, 14, 22, 15);
                e.Graphics.FillRectangle(Brushes.Gold, 3, 17, 22, 13);
            };
            else icon.Font = new Font("Segoe MDL2 Assets", 23, GraphicsUnit.Pixel);
            Label(form, item.LastWriteTime.ToString("dd MMM yyyy    HH:mm"), 513, y, 210, 42, 16, Muted);
            Label(form, folder ? "File folder" : "Windows batch file", 739, y, 200, 42, 16, Muted);
            if (i != selected) { Label(form, item.Name, 82, y, 420, 42, 18, Ink); continue; }
            var button = new Button { Text = next, UseMnemonic = false, FlatStyle = FlatStyle.Flat,
                TextAlign = ContentAlignment.MiddleLeft, Bounds = new Rectangle(78, y, 420, 42),
                ForeColor = Ink, BackColor = Color.FromArgb(225, 240, 253),
                Font = new Font("Segoe UI", 18, GraphicsUnit.Pixel) };
            button.FlatAppearance.BorderSize = 0;
            button.Width = Math.Min(420, TextRenderer.MeasureText(next, button.Font).Width + 32);
            button.Click += delegate {
                if (final) { form.DialogResult = DialogResult.OK; form.Close(); }
                else Page(form, (DirectoryInfo)item, trail + "    ›    " + next, parts, index + 1);
            };
            form.Controls.Add(button);
        }
        Label(form, items.Count + (items.Count == 1 ? " item" : " items"), 32, 493, 180, 36, 15, Muted);
    }

    public static int Show(string root, string route, string desktop)
    {
        Desktop.CheckDesktop(desktop);
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
        using (var form = new Form { ClientSize = new Size(960, 540), BackColor = Color.White,
            AutoScaleMode = AutoScaleMode.None, FormBorderStyle = FormBorderStyle.FixedSingle })
        {
            var dir = new DirectoryInfo(root);
            Page(form, dir, dir.Name, route.Split(Path.DirectorySeparatorChar), 0);
            Application.Run(form);
            return form.DialogResult == DialogResult.OK ? Selected : 1;
        }
    }
}
