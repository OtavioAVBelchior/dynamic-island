using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;
using DynamicIsland.Models;
using Color = System.Windows.Media.Color;
using ColorConverter = System.Windows.Media.ColorConverter;
using Point = System.Windows.Point;
using Brush = System.Windows.Media.Brush;
using Brushes = System.Windows.Media.Brushes;

namespace DynamicIsland.UI;

public static class AgentLogos
{
    private static Color Hex(string hex) => (Color)ColorConverter.ConvertFromString(hex);

    private static LinearGradientBrush Grad(string c1, string c2) =>
        new(Hex(c1), Hex(c2), new Point(0, 0), new Point(1, 1));

    public static UIElement Create(AgentId agent, double size = 14)
    {
        var vb = new Viewbox
        {
            Width = size,
            Height = size,
            Stretch = Stretch.Uniform
        };

        var canvas = new Canvas { Width = 24, Height = 24 };

        switch (agent)
        {
            case AgentId.Claude:
            {
                var brush = Grad("#F8B48E", "#D96B43");
                AddLine(canvas, 12, 2.8, 12, 21.2, brush, 2.2);
                AddLine(canvas, 2.8, 12, 21.2, 12, brush, 2.2);
                AddLine(canvas, 5.4, 5.4, 18.6, 18.6, brush, 2.1);
                AddLine(canvas, 18.6, 5.4, 5.4, 18.6, brush, 2.1);
                AddLine(canvas, 8.2, 3.6, 15.8, 20.4, brush, 1.4);
                AddLine(canvas, 20.4, 8.2, 3.6, 15.8, brush, 1.4);
                AddDot(canvas, 12, 12, 2.2, new SolidColorBrush(Hex("#FFF4ED")));
                break;
            }
            case AgentId.Agy:
            {
                var brush = Grad("#38BDF8", "#A855F7");
                var orbit = new Ellipse
                {
                    Width = 19,
                    Height = 8.4,
                    Stroke = brush,
                    StrokeThickness = 1.6,
                    Opacity = 0.9,
                    RenderTransformOrigin = new Point(0.5, 0.5),
                    RenderTransform = new RotateTransform(-28)
                };
                Canvas.SetLeft(orbit, 2.5);
                Canvas.SetTop(orbit, 7.8);
                canvas.Children.Add(orbit);

                var path = new Path
                {
                    Data = Geometry.Parse("M12,3.2 L17.4,18.8 H14.5 L13.3,15.1 H10.7 L9.5,18.8 H6.6 Z M11.3,12.7 H12.7 L12,10.2 Z"),
                    Fill = brush
                };
                canvas.Children.Add(path);
                AddDot(canvas, 18.8, 7.4, 1.5, new SolidColorBrush(Hex("#E0F2FE")));
                break;
            }
            case AgentId.Codex:
            {
                var brush = Grad("#6EE7B7", "#10B981");
                var hex = new Path
                {
                    Data = Geometry.Parse("M12,2.6 L19.8,7.1 V16.9 L12,21.4 L4.2,16.9 V7.1 Z"),
                    Stroke = brush,
                    StrokeThickness = 1.8,
                    Fill = new SolidColorBrush(Color.FromArgb(30, 16, 185, 129))
                };
                canvas.Children.Add(hex);

                var code = new Path
                {
                    Data = Geometry.Parse("M9.6,9.2 L6.8,12 L9.6,14.8 M14.4,9.2 L17.2,12 L14.4,14.8 M12.8,8.4 L11.2,15.6"),
                    Stroke = new SolidColorBrush(Hex("#ECFDF5")),
                    StrokeThickness = 1.7,
                    StrokeStartLineCap = PenLineCap.Round,
                    StrokeEndLineCap = PenLineCap.Round,
                    StrokeLineJoin = PenLineJoin.Round
                };
                canvas.Children.Add(code);
                break;
            }
            case AgentId.Grok:
            {
                var brush = Grad("#FFFFFF", "#94A3B8");
                var ring = new Ellipse
                {
                    Width = 16.4,
                    Height = 16.4,
                    Stroke = brush,
                    StrokeThickness = 1.9
                };
                Canvas.SetLeft(ring, 3.8);
                Canvas.SetTop(ring, 3.8);
                canvas.Children.Add(ring);
                AddLine(canvas, 6.0, 18.2, 18.4, 5.4, Brushes.White, 2.3);
                AddDot(canvas, 15.8, 15.6, 1.6, new SolidColorBrush(Hex("#E2E8F0")));
                break;
            }
            case AgentId.Gemini:
            {
                var brush = Grad("#60A5FA", "#E879F9");
                var star = new Path
                {
                    Data = Geometry.Parse("M12,2.5 C12.8,7.8 16.2,11.2 21.5,12 C16.2,12.8 12.8,16.2 12,21.5 C11.2,16.2 7.8,12.8 2.5,12 C7.8,11.2 11.2,7.8 12,2.5 Z"),
                    Fill = brush
                };
                canvas.Children.Add(star);
                break;
            }
            default:
            {
                var rect = new System.Windows.Shapes.Rectangle
                {
                    Width = 17,
                    Height = 15,
                    RadiusX = 4,
                    RadiusY = 4,
                    Stroke = new SolidColorBrush(Hex("#FBBF24")),
                    StrokeThickness = 1.8
                };
                Canvas.SetLeft(rect, 3.5);
                Canvas.SetTop(rect, 4.5);
                canvas.Children.Add(rect);
                break;
            }
        }

        vb.Child = canvas;
        return vb;
    }

    private static void AddLine(Canvas c, double x1, double y1, double x2, double y2, Brush stroke, double thickness)
    {
        c.Children.Add(new Line
        {
            X1 = x1,
            Y1 = y1,
            X2 = x2,
            Y2 = y2,
            Stroke = stroke,
            StrokeThickness = thickness,
            StrokeStartLineCap = PenLineCap.Round,
            StrokeEndLineCap = PenLineCap.Round
        });
    }

    private static void AddDot(Canvas c, double cx, double cy, double r, Brush fill)
    {
        var el = new Ellipse { Width = r * 2, Height = r * 2, Fill = fill };
        Canvas.SetLeft(el, cx - r);
        Canvas.SetTop(el, cy - r);
        c.Children.Add(el);
    }
}
