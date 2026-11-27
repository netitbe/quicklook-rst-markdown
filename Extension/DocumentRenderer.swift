// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

import Foundation
import JavaScriptCore
import UniformTypeIdentifiers

enum DocumentRenderer {
    private static let maxBytes = 4 * 1024 * 1024

    private static let bundle = Bundle(for: BundleToken.self)
    private final class BundleToken {}

    private static func resource(_ name: String, _ ext: String) -> String {
        guard let u = bundle.url(forResource: name, withExtension: ext),
              let s = try? String(contentsOf: u, encoding: .utf8) else { return "" }
        return s
    }

    // MARK: - Public

    static func renderPage(for url: URL) -> String {
        let dir = url.deletingLastPathComponent()
        let (text, truncated) = readText(url)
        let name = url.lastPathComponent.lowercased()
        let isRST = ["rst", "rest", "restx"].contains(url.pathExtension.lowercased()) || name.hasSuffix(".rst.txt")

        var body: String
        if let html = runJS(kind: isRST ? "rst" : "md", text: text, baseDir: dir) {
            body = html
        } else {
            body = "<pre>" + escape(text) + "</pre>"
        }
        if truncated {
            body += "<p><em>Preview truncated (file larger than \(maxBytes / 1024 / 1024) MB).</em></p>"
        }
        body = ImageInliner.inline(html: body, baseDir: dir)
        return "<!DOCTYPE html><html><head><meta charset=\"utf-8\">"
            + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
            + "<title>\(escape(url.lastPathComponent))</title><style>\(resource("style", "css"))</style></head>"
            + "<body>\(body)</body></html>"
    }

    // MARK: - File reading

    private static func readText(_ url: URL) -> (String, Bool) {
        guard let fh = try? FileHandle(forReadingFrom: url) else { return ("Unable to read file.", false) }
        defer { try? fh.close() }
        let data = (try? fh.read(upToCount: maxBytes + 1)) ?? Data()
        let truncated = data.count > maxBytes
        let slice = truncated ? data.prefix(maxBytes) : data
        if let s = String(data: slice, encoding: .utf8) { return (s, truncated) }
        if let s = String(data: slice, encoding: .utf16) { return (s, truncated) }
        return (String(decoding: slice, as: UTF8.self), truncated)
    }

    // MARK: - JavaScript bridge

    private static func runJS(kind: String, text: String, baseDir: URL) -> String? {
        guard let ctx = JSContext() else { return nil }
        var failed = false
        ctx.exceptionHandler = { _, exc in
            failed = true
            NSLog("RichQuickLook JS error: \(exc?.toString() ?? "?")")
        }
        for lib in ["marked", "hl", "rst", "render"] {
            ctx.evaluateScript(resource(lib, "js"))
        }
        let readFile: @convention(block) (String) -> Any = { rel in
            let u = URL(fileURLWithPath: rel, relativeTo: baseDir).standardizedFileURL
            guard let d = try? Data(contentsOf: u), d.count < 2_000_000,
                  let s = String(data: d, encoding: .utf8) else { return NSNull() }
            return s
        }
        guard let fn = ctx.objectForKeyedSubscript("renderDocument"), !fn.isUndefined else { return nil }
        let result = fn.call(withArguments: [kind, text, unsafeBitCast(readFile, to: AnyObject.self)])
        if failed { return nil }
        return result?.toString()
    }

    static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
    }
}
