// Synthetic WinForms rehearsal. Refuse to create any UI on the input desktop.
using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

static class Parcel
{
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern IntPtr GetThreadDesktop(uint id);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool GetUserObjectInformation(IntPtr desktop,
        int index, out int value, int size, out int needed);

    [STAThread] static int Main(string[] args)
    {
        int active, needed;
        if (!GetUserObjectInformation(GetThreadDesktop(GetCurrentThreadId()), 6,
            out active, sizeof(int), out needed) || active != 0) return 2;
        if (Array.IndexOf(args, "--legacy-dpi") < 0) SetProcessDPIAware();
        var form = new Form { Text = args.Length > 0 ? args[0] : "Dispatch",
            ClientSize = new Size(641, 321), Font = new Font("Segoe UI", 14),
            StartPosition = FormStartPosition.CenterScreen, BackColor = Color.WhiteSmoke };
        var panel = new Panel { Bounds = new Rectangle(24, 24, 592, 272), BackColor = Color.White };
        form.Controls.Add(panel);
        var status = new Label { Text = "Select a delivery slot", Bounds = new Rectangle(24, 22, 510, 40) };
        var slot = new Panel { Bounds = new Rectangle(24, 84, 544, 74), BackColor = Color.MidnightBlue };
        var confirm = new Button { Text = "Confirm", Enabled = false, Bounds = new Rectangle(384, 190, 184, 54) };
        panel.Controls.AddRange(new Control[] { status, slot, confirm });
        slot.Paint += delegate(object sender, PaintEventArgs e) {
            e.Graphics.DrawString("Morning     08:00 to 10:00", form.Font, Brushes.White, 18, 22);
        };
        slot.ContextMenu = new ContextMenu(new[] {
            new MenuItem("Unavailable") { Enabled = false },
            new MenuItem("-"),
            new MenuItem("Slot details", delegate { status.Text = "Morning details"; }),
            new MenuItem("Cancel selection", delegate { status.Text = "Cancelled"; })
        });
        if (Array.IndexOf(args, "--nested-menu") >= 0)
        {
            var service = new MenuItem("Service", new[] {
                new MenuItem("Overview", delegate { status.Text = "Service overview"; }),
                new MenuItem("Delivery", new[] {
                    new MenuItem("Overview", delegate { status.Text = "Delivery overview"; }),
                    new MenuItem("Tracking", delegate { status.Text = "Tracking verified"; }),
                    new MenuItem("Unavailable") { Enabled = false }
                }),
                new MenuItem("Notifications") { Enabled = false }
            });
            if (Array.IndexOf(args, "--duplicates") >= 0)
            {
                service.MenuItems.Add(new MenuItem("Duplicate"));
                service.MenuItems.Add(new MenuItem("Duplicate"));
            }
            if (Array.IndexOf(args, "--right-edge") >= 0)
            {
                form.StartPosition = FormStartPosition.Manual;
                var screen = Screen.PrimaryScreen.WorkingArea;
                form.Location = new Point(screen.Right - form.Width - 4, screen.Top + 40);
            }
            slot.ContextMenu.MenuItems.Add(service);
            slot.ContextMenu.MenuItems.Add(new MenuItem("Restricted", new[] {
                new MenuItem("Unavailable")
            }) { Enabled = false });
        }
        if (Array.IndexOf(args, "--large-menu") >= 0)
        {
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(40, 40);
            slot.Top = 184;
            confirm.Top = 100;
            foreach (string label in new[] { "Service level", "Delivery notes", "Address", "Driver",
                "Route", "Tracking history", "Package size", "Weight", "Reference number", "Insurance",
                "Handling instructions", "Special requests", "Notifications", "Proof of delivery" })
                slot.ContextMenu.MenuItems.Add(new MenuItem(label) { Enabled = false });
            slot.ContextMenu.MenuItems.Add(new MenuItem("Check delivery status",
                delegate { status.Text = "Status verified"; }));
        }
        if (Array.IndexOf(args, "--offset-menu") >= 0)
        {
            // Some controls open their menu at a fixed point instead of the cursor.
            var menu = slot.ContextMenu;
            slot.ContextMenu = null;
            slot.MouseUp += delegate(object sender, MouseEventArgs e) {
                if (e.Button == MouseButtons.Right)
                    menu.Show(form, e.X < slot.Width / 2 ? new Point(360, 200) : new Point(32, 16));
            };
            slot.Disposed += delegate { menu.Dispose(); };
        }
        slot.MouseDown += delegate(object sender, MouseEventArgs e) {
            if (e.Button != MouseButtons.Left) return;
            status.Text = "Morning selected";
            slot.BackColor = Color.Teal;
            confirm.Enabled = true;
        };
        confirm.Click += delegate {
            using (var dialog = new Form { Text = "Delivery", ClientSize = new Size(330, 150),
                StartPosition = FormStartPosition.CenterParent, Font = form.Font })
            {
                dialog.Controls.Add(new Label { Text = "Morning delivery booked", Bounds = new Rectangle(14, 14, 300, 40) });
                dialog.Controls.Add(new Button { Text = "Done", DialogResult = DialogResult.OK,
                    Bounds = new Rectangle(170, 78, 140, 48) });
                dialog.ShowDialog(form);
            }
            status.Text = "Booked";
        };
        Application.Run(form);
        return 0;
    }
}
