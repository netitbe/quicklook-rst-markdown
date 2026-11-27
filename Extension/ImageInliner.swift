// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

import Foundation
import UniformTypeIdentifiers

/// Replaces every <img src="…"> with a data: URI so the preview is fully self-contained.
/// Handles relative paths, absolute paths, file:// URLs and (best effort, short timeout) remote images.
enum ImageInliner {
    private static let maxImageBytes = 12 * 1024 * 1024
    private static let remoteTimeout: TimeInterval = 4

    static func inline(html: String, baseDir: URL) -> String {
        guard let re = try? NSRegularExpression(
            pattern: #"(<img\b[^>]*?\bsrc\s*=\s*)(["'])(.*?)\2"#,
            options: [.caseInsensitive, .dotMatchesLineSeparators]) else { return html }
        let ns = html as NSString
        let matches = re.matches(in: html, range: NSRange(location: 0, length: ns.length))
        if matches.isEmpty { return html }

        var sources = Set<String>()
        for m in matches { sources.insert(decodeEntities(ns.substring(with: m.range(at: 3)))) }

        var resolved = [String: String]()
        let lock = NSLock()
        let group = DispatchGroup()
        let session = URLSession(configuration: {
            let c = URLSessionConfiguration.ephemeral
            c.timeoutIntervalForRequest = remoteTimeout
            c.timeoutIntervalForResource = remoteTimeout + 2
            c.httpAdditionalHeaders = ["User-Agent": "QuickLookPreview", "Accept": "image/*,*/*;q=0.5"]
            return c
        }())

        for src in sources {
            if src.hasPrefix("data:") || src.hasPrefix("#") || src.isEmpty { continue }
            if src.hasPrefix("http://") || src.hasPrefix("https://") || src.hasPrefix("//") {
                guard let u = URL(string: src.hasPrefix("//") ? "https:" + src : src) else { continue }
                group.enter()
                session.dataTask(with: u) { data, response, _ in
                    defer { group.leave() }
                    guard let data = data, data.count <= maxImageBytes else { return }
                    let mime = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Type")?
                        .split(separator: ";").first.map { $0.trimmingCharacters(in: .whitespaces).lowercased() }
                    let ext = u.pathExtension.lowercased()
                    var type = (mime?.hasPrefix("image/") == true) ? mime! : mimeFor(ext: ext)
                    if type == nil || type == "application/octet-stream" { type = sniff(data) }
                    guard let t = type else { return }
                    lock.lock(); resolved[src] = "data:\(t);base64,\(data.base64EncodedString())"; lock.unlock()
                }.resume()
            } else if let u = localURL(src, baseDir: baseDir) {
                if let data = try? Data(contentsOf: u), data.count <= maxImageBytes,
                   let t = mimeFor(ext: u.pathExtension.lowercased()) ?? sniff(data) {
                    lock.lock(); resolved[src] = "data:\(t);base64,\(data.base64EncodedString())"; lock.unlock()
                }
            }
        }
        _ = group.wait(timeout: .now() + remoteTimeout + 3)
        session.invalidateAndCancel()

        var out = html as NSString
        for m in matches.reversed() {
            let src = decodeEntities(ns.substring(with: m.range(at: 3)))
            lock.lock(); let r = resolved[src]; lock.unlock()
            guard let uri = r else { continue }
            out = out.replacingCharacters(in: m.range(at: 3), with: uri) as NSString
        }
        return out as String
    }

    private static func localURL(_ src: String, baseDir: URL) -> URL? {
        var s = src
        if let i = s.firstIndex(where: { $0 == "?" || $0 == "#" }) { s = String(s[..<i]) }
        if s.hasPrefix("file://") { return URL(string: s) }
        guard let decoded = s.removingPercentEncoding ?? Optional(s), !decoded.isEmpty else { return nil }
        let direct = decoded.hasPrefix("/")
            ? URL(fileURLWithPath: decoded)
            : URL(fileURLWithPath: decoded, relativeTo: baseDir).standardizedFileURL
        if FileManager.default.isReadableFile(atPath: direct.path) { return direct }
        // "/docs/img.png" style root-relative paths: try relative to the document too
        if decoded.hasPrefix("/") {
            let rel = URL(fileURLWithPath: String(decoded.dropFirst()), relativeTo: baseDir).standardizedFileURL
            if FileManager.default.isReadableFile(atPath: rel.path) { return rel }
        }
        return nil
    }

    private static func mimeFor(ext: String) -> String? {
        switch ext {
        case "svg", "svgz": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg", "jpe": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "bmp": return "image/bmp"
        case "ico": return "image/x-icon"
        case "tif", "tiff": return "image/tiff"
        case "heic": return "image/heic"
        case "avif": return "image/avif"
        default:
            if let t = UTType(filenameExtension: ext), t.conforms(to: .image) { return t.preferredMIMEType }
            return nil
        }
    }

    private static func sniff(_ d: Data) -> String? {
        let b = [UInt8](d.prefix(12))
        if b.starts(with: [0x89, 0x50, 0x4E, 0x47]) { return "image/png" }
        if b.starts(with: [0xFF, 0xD8, 0xFF]) { return "image/jpeg" }
        if b.starts(with: [0x47, 0x49, 0x46]) { return "image/gif" }
        if b.count >= 12, Array(b[0...3]) == [0x52, 0x49, 0x46, 0x46], Array(b[8...11]) == [0x57, 0x45, 0x42, 0x50] { return "image/webp" }
        if let head = String(data: d.prefix(512), encoding: .utf8), head.contains("<svg") { return "image/svg+xml" }
        return nil
    }

    private static func decodeEntities(_ s: String) -> String {
        s.replacingOccurrences(of: "&amp;", with: "&")
            .replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&#39;", with: "'")
            .replacingOccurrences(of: "&lt;", with: "<")
            .replacingOccurrences(of: "&gt;", with: ">")
    }
}
