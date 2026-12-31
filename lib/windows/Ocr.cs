using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Threading;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

static class Ocr
{
    static OcrEngine engine;
    public static Rectangle Region;

    // The inbox WinMetadata files work without the SDK's combined Windows.winmd.
    // AsTask references that combined assembly. Use the WinRT completion event directly.
    static T Wait<T>(Windows.Foundation.IAsyncOperation<T> operation)
    {
        using (var done = new ManualResetEventSlim())
        {
            operation.Completed = (op, status) => done.Set();
            done.Wait();
            return operation.GetResults();
        }
    }

    public static object Read()
    {
        Desktop.Check();
        if (engine == null) engine = OcrEngine.TryCreateFromUserProfileLanguages();
        if (engine == null) throw new Exception("Windows OCR requires a supported profile language with OCR installed.");
        if (Region.Width > OcrEngine.MaxImageDimension || Region.Height > OcrEngine.MaxImageDimension)
            throw new Exception("Client exceeds Windows OCR image size limit.");
        using (var stream = new InMemoryRandomAccessStream())
        {
            // Exclude padding and the underlying form when a modal is open.
            using (var image = new Bitmap("frame.png"))
            using (var crop = image.Clone(Region, PixelFormat.Format24bppRgb))
            using (var bytes = new MemoryStream())
            using (var writer = new DataWriter(stream))
            {
                crop.Save(bytes, ImageFormat.Png);
                writer.WriteBytes(bytes.ToArray());
                Wait<uint>(writer.StoreAsync());
                writer.DetachStream();
            }
            stream.Seek(0);
            var decoder = Wait(BitmapDecoder.CreateAsync(stream));
            using (var bitmap = Wait(decoder.GetSoftwareBitmapAsync()))
            {
                var result = Wait(engine.RecognizeAsync(bitmap));
                return result.Lines.SelectMany(line => line.Words.Select(word => new {
                    text = word.Text, x = Region.X + word.BoundingRect.X, y = Region.Y + word.BoundingRect.Y,
                    width = word.BoundingRect.Width, height = word.BoundingRect.Height
                })).ToArray();
            }
        }
    }
}
