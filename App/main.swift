// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

import Cocoa

final class AppDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let text = """
        Rich Quick Look is installed.

        It adds Quick Look previews for reStructuredText (.rst, .rest) and Markdown (.md, .markdown) files: select a file in Finder and press Space.

        If previews do not appear, enable the extension in System Settings › Login Items & Extensions › Quick Look (on macOS 14: Privacy & Security › Extensions › Quick Look), then reset the Quick Look cache.

        You can quit this app; the extension keeps working.
        """
        let label = NSTextField(wrappingLabelWithString: text)
        label.font = .systemFont(ofSize: 13)
        let b1 = NSButton(title: "Open Extension Settings…", target: self, action: #selector(openSettings))
        let b2 = NSButton(title: "Reset Quick Look Cache", target: self, action: #selector(resetCache))
        let buttons = NSStackView(views: [b1, b2]); buttons.spacing = 10
        let stack = NSStackView(views: [label, buttons])
        stack.orientation = .vertical; stack.alignment = .leading; stack.spacing = 16
        stack.edgeInsets = NSEdgeInsets(top: 22, left: 22, bottom: 22, right: 22)
        stack.translatesAutoresizingMaskIntoConstraints = false

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 520, height: 290),
                          styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "Rich Quick Look"
        window.contentView = NSView()
        window.contentView!.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: window.contentView!.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: window.contentView!.trailingAnchor),
            stack.topAnchor.constraint(equalTo: window.contentView!.topAnchor),
            stack.bottomAnchor.constraint(equalTo: window.contentView!.bottomAnchor),
            label.widthAnchor.constraint(equalToConstant: 476),
        ])
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openSettings() {
        for s in ["x-apple.systempreferences:com.apple.ExtensionsPreferences",
                  "x-apple.systempreferences:com.apple.preferences.extensions"] {
            if let u = URL(string: s), NSWorkspace.shared.open(u) { return }
        }
    }

    @objc func resetCache() {
        for args in [["-r"], ["-r", "cache"]] {
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/bin/qlmanage")
            p.arguments = args
            try? p.run(); p.waitUntilExit()
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
