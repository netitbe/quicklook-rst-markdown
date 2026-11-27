// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

import Foundation
import QuickLookUI
import UniformTypeIdentifiers

/// Quick Look data-based preview: renders .rst / .md to a self-contained HTML page
/// (CSS, images and syntax colours are all inlined, so no sibling files are needed by the viewer).
@objc(PreviewProvider)
final class PreviewProvider: QLPreviewProvider, QLPreviewingController {
    func providePreview(for request: QLFilePreviewRequest) async throws -> QLPreviewReply {
        let url = request.fileURL
        let reply = QLPreviewReply(dataOfContentType: .html,
                                   contentSize: CGSize(width: 980, height: 1200)) { reply in
            reply.stringEncoding = .utf8
            return Data(DocumentRenderer.renderPage(for: url).utf8)
        }
        reply.title = url.lastPathComponent
        return reply
    }
}
