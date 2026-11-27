// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>
//
// Draws the app icon with AppKit and writes an .iconset folder.
// Usage: swift tools/make-icon.swift Resources/AppIcon.iconset && iconutil -c icns Resources/AppIcon.iconset
import AppKit

func color(_ hex: UInt32, _ a: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: a)
}
func rr(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ r: CGFloat) -> NSBezierPath {
    NSBezierPath(roundedRect: NSRect(x: x, y: y, width: w, height: h), xRadius: r, yRadius: r)
}
func fill(_ p: NSBezierPath, _ c: NSColor) { c.setFill(); p.fill() }

/// Draws the 1024x1024 design in a top-left origin coordinate space.
func drawIcon() {
    // squircle body
    let body = rr(100, 100, 824, 824, 186)
    NSGraphicsContext.saveGraphicsState()
    let sh = NSShadow(); sh.shadowColor = color(0x1e1b4b, 0.45); sh.shadowBlurRadius = 28; sh.shadowOffset = NSSize(width: 0, height: -14)
    sh.set(); fill(body, color(0x4338ca))
    NSGraphicsContext.restoreGraphicsState()
    NSGraphicsContext.saveGraphicsState()
    body.addClip()
    NSGradient(colors: [color(0x4338ca), color(0x7c3aed), color(0xdb2777)], atLocations: [0, 0.55, 1], colorSpace: .sRGB)!
        .draw(from: NSPoint(x: 160, y: 100), to: NSPoint(x: 860, y: 924), options: [])
    // soft top highlight
    NSGradient(colors: [color(0xffffff, 0.22), color(0xffffff, 0)], atLocations: [0, 1], colorSpace: .sRGB)!
        .draw(from: NSPoint(x: 512, y: 100), to: NSPoint(x: 512, y: 520), options: [])
    NSGraphicsContext.restoreGraphicsState()

    // page with folded corner
    let px: CGFloat = 262, py: CGFloat = 188, pw: CGFloat = 500, ph: CGFloat = 640, cut: CGFloat = 120
    let page = NSBezierPath()
    page.move(to: NSPoint(x: px + 36, y: py))
    page.line(to: NSPoint(x: px + pw - cut, y: py))
    page.line(to: NSPoint(x: px + pw, y: py + cut))
    page.line(to: NSPoint(x: px + pw, y: py + ph - 36))
    page.curve(to: NSPoint(x: px + pw - 36, y: py + ph), controlPoint1: NSPoint(x: px + pw, y: py + ph - 16), controlPoint2: NSPoint(x: px + pw - 16, y: py + ph))
    page.line(to: NSPoint(x: px + 36, y: py + ph))
    page.curve(to: NSPoint(x: px, y: py + ph - 36), controlPoint1: NSPoint(x: px + 16, y: py + ph), controlPoint2: NSPoint(x: px, y: py + ph - 16))
    page.line(to: NSPoint(x: px, y: py + 36))
    page.curve(to: NSPoint(x: px + 36, y: py), controlPoint1: NSPoint(x: px, y: py + 16), controlPoint2: NSPoint(x: px + 16, y: py))
    page.close()
    NSGraphicsContext.saveGraphicsState()
    let ps = NSShadow(); ps.shadowColor = color(0x1e1b4b, 0.4); ps.shadowBlurRadius = 30; ps.shadowOffset = NSSize(width: 0, height: -16)
    ps.set(); fill(page, color(0xffffff))
    NSGraphicsContext.restoreGraphicsState()
    let fold = NSBezierPath()
    fold.move(to: NSPoint(x: px + pw - cut, y: py)); fold.line(to: NSPoint(x: px + pw - cut, y: py + cut))
    fold.line(to: NSPoint(x: px + pw, y: py + cut)); fold.close()
    fill(fold, color(0xe0e7ff))

    // heading + text lines
    fill(rr(310, 252, 250, 46, 12), color(0x1e1b4b))
    fill(rr(310, 330, 400, 22, 11), color(0xcbd5e1))
    fill(rr(310, 372, 330, 22, 11), color(0xcbd5e1))

    // code block
    fill(rr(310, 424, 404, 160, 20), color(0x1f2430))
    fill(rr(340, 456, 110, 16, 8), color(0xff7b72))
    fill(rr(466, 456, 150, 16, 8), color(0x79c0ff))
    fill(rr(370, 490, 190, 16, 8), color(0xa5d6ff))
    fill(rr(370, 524, 130, 16, 8), color(0x7ee787))
    fill(rr(516, 524, 90, 16, 8), color(0xffa657))

    // table
    let tx: CGFloat = 310, ty: CGFloat = 612, tw: CGFloat = 404
    fill(rr(tx, ty, tw, 150, 14), color(0xf1f5f9))
    NSGraphicsContext.saveGraphicsState()
    rr(tx, ty, tw, 150, 14).addClip()
    fill(NSBezierPath(rect: NSRect(x: tx, y: ty, width: tw, height: 50)), color(0xc7d2fe))
    color(0xa5b4fc).setStroke()
    for i in 1...2 { let v = NSBezierPath(); v.lineWidth = 4; v.move(to: NSPoint(x: tx + CGFloat(i) * tw / 3, y: ty)); v.line(to: NSPoint(x: tx + CGFloat(i) * tw / 3, y: ty + 150)); v.stroke() }
    for i in 1...2 { let h = NSBezierPath(); h.lineWidth = 4; h.move(to: NSPoint(x: tx, y: ty + CGFloat(i) * 50)); h.line(to: NSPoint(x: tx + tw, y: ty + CGFloat(i) * 50)); h.stroke() }
    NSGraphicsContext.restoreGraphicsState()
    color(0xa5b4fc).setStroke(); let tb = rr(tx, ty, tw, 150, 14); tb.lineWidth = 4; tb.stroke()

    // "Quick Look" eye badge
    let cx: CGFloat = 742, cy: CGFloat = 742, r: CGFloat = 122
    NSGraphicsContext.saveGraphicsState()
    let bs = NSShadow(); bs.shadowColor = color(0x1e1b4b, 0.45); bs.shadowBlurRadius = 24; bs.shadowOffset = NSSize(width: 0, height: -10)
    bs.set(); fill(NSBezierPath(ovalIn: NSRect(x: cx - r, y: cy - r, width: 2 * r, height: 2 * r)), color(0xf59e0b))
    NSGraphicsContext.restoreGraphicsState()
    let circle = NSBezierPath(ovalIn: NSRect(x: cx - r, y: cy - r, width: 2 * r, height: 2 * r))
    NSGraphicsContext.saveGraphicsState(); circle.addClip()
    NSGradient(colors: [color(0xfde68a), color(0xf59e0b)], atLocations: [0, 1], colorSpace: .sRGB)!
        .draw(from: NSPoint(x: cx - r, y: cy - r), to: NSPoint(x: cx + r, y: cy + r), options: [])
    NSGraphicsContext.restoreGraphicsState()
    color(0xffffff).setStroke(); circle.lineWidth = 12; circle.stroke()
    // eye
    let eye = NSBezierPath()
    eye.move(to: NSPoint(x: cx - 78, y: cy))
    eye.curve(to: NSPoint(x: cx + 78, y: cy), controlPoint1: NSPoint(x: cx - 40, y: cy - 66), controlPoint2: NSPoint(x: cx + 40, y: cy - 66))
    eye.curve(to: NSPoint(x: cx - 78, y: cy), controlPoint1: NSPoint(x: cx + 40, y: cy + 66), controlPoint2: NSPoint(x: cx - 40, y: cy + 66))
    eye.close(); fill(eye, color(0xffffff))
    fill(NSBezierPath(ovalIn: NSRect(x: cx - 30, y: cy - 30, width: 60, height: 60)), color(0x4338ca))
    fill(NSBezierPath(ovalIn: NSRect(x: cx - 9, y: cy - 17, width: 18, height: 18)), color(0xffffff))
}

func render(px: Int) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4,
                               hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    rep.size = NSSize(width: px, height: px)
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = ctx
    ctx.imageInterpolation = .high
    let t = NSAffineTransform()
    t.translateX(by: 0, yBy: CGFloat(px)); t.scaleX(by: CGFloat(px) / 1024, yBy: -CGFloat(px) / 1024); t.concat()
    drawIcon()
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])!
}

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "AppIcon.iconset"
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
let sizes: [(String, Int)] = [("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64), ("128x128", 128), ("128x128@2x", 256),
                              ("256x256", 256), ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)]
for (name, px) in sizes { try! render(px: px).write(to: URL(fileURLWithPath: "\(out)/icon_\(name).png")) }
print("wrote \(sizes.count) images to \(out)")
