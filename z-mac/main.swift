import AppKit
import Foundation
import WebKit

private let appName = "Mindwtr Z"
private let appIdentifier = "local.zane.mindwtrz"
private let appScheme = "mindwtrz"
private let entryURL = URL(string: "\(appScheme)://app/index.html")!

private final class OfflineResources: NSObject, WKURLSchemeHandler {
    private static let mimeTypes = [
        "/index.html": "text/html",
        "/app.js": "text/javascript",
        "/app.css": "text/css",
    ]
    private static let contentPolicy =
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data:; font-src 'self'; connect-src 'none'; " +
        "base-uri 'none'; form-action 'none'"

    func webView(_ webView: WKWebView, start urlSchemeTask: any WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url,
              url.scheme == appScheme, url.host == "app", url.port == nil,
              url.user == nil, url.password == nil,
              let mimeType = Self.mimeTypes[url.path],
              let resources = Bundle.main.resourceURL else {
            urlSchemeTask.didFailWithError(URLError(.unsupportedURL))
            return
        }

        do {
            let file = resources.appendingPathComponent("web", isDirectory: true)
                .appendingPathComponent(url.lastPathComponent)
            var contents = try Data(contentsOf: file)
            if url.path == "/index.html" {
                guard var html = String(data: contents, encoding: .utf8),
                      let head = html.range(of: #"<head(?:\s+[^>]*)?>"#, options: [.regularExpression, .caseInsensitive]) else {
                    throw URLError(.cannotDecodeContentData)
                }
                let policy = "<meta http-equiv=\"Content-Security-Policy\" content=\"\(Self.contentPolicy)\">"
                html.insert(contentsOf: policy, at: head.upperBound)
                contents = Data(html.utf8)
            }
            let response = HTTPURLResponse(
                url: url,
                statusCode: 200,
                httpVersion: "HTTP/1.1",
                headerFields: [
                    "Content-Type": "\(mimeType); charset=utf-8",
                    "Content-Security-Policy": Self.contentPolicy,
                    "Cache-Control": "no-store",
                ]
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(contents)
            urlSchemeTask.didFinish()
        } catch {
            urlSchemeTask.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: any WKURLSchemeTask) {}
}

private final class TaskStore {
    let file: URL
    private var canSave = true

    init(directory: URL) {
        file = directory.appendingPathComponent("tasks.json")
    }

    func loadAsScript() -> String {
        do {
            let data = try Data(contentsOf: file)
            guard try JSONSerialization.jsonObject(with: data) is [String: Any] else {
                throw CocoaError(.fileReadCorruptFile)
            }
            let encoded = data.base64EncodedString()
            return """
                window.__Z_DATA__ = JSON.parse(new TextDecoder().decode(
                    Uint8Array.from(atob('\(encoded)'), byte => byte.charCodeAt(0))
                ));
                """
        } catch let error as NSError where error.domain == NSCocoaErrorDomain
            && error.code == NSFileReadNoSuchFileError {
            return "window.__Z_DATA__ = null;"
        } catch {
            canSave = false
            NSLog("Mindwtr Z could not load tasks.json: %@", error.localizedDescription)
            return """
                window.__Z_DATA__ = null;
                window.addEventListener('DOMContentLoaded', () => {
                    window.dispatchEvent(new Event('saveerror'));
                });
                """
        }
    }

    func save(_ json: String) throws {
        guard canSave else {
            throw CocoaError(.fileWriteUnknown)
        }
        let data = Data(json.utf8)
        guard try JSONSerialization.jsonObject(with: data) is [String: Any] else {
            throw CocoaError(.fileWriteInapplicableStringEncoding)
        }
        try FileManager.default.createDirectory(
            at: file.deletingLastPathComponent(),
            withIntermediateDirectories: true,
            attributes: [.posixPermissions: 0o700]
        )
        try data.write(to: file, options: .atomic)
    }
}

private final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private let store: TaskStore
    private let smokeDirectory: URL?
    private var window: NSWindow?
    private var smokeTimer: Timer?

    init(store: TaskStore, smokeDirectory: URL?) {
        self.store = store
        self.smokeDirectory = smokeDirectory
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        installMainMenu()
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        configuration.setURLSchemeHandler(OfflineResources(), forURLScheme: appScheme)
        configuration.userContentController.add(self, name: "save")
        configuration.userContentController.addUserScript(WKUserScript(
            source: store.loadAsScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true
        ))
        if smokeDirectory != nil {
            configuration.userContentController.addUserScript(WKUserScript(
                source: """
                    window.__Z_SMOKE_ERRORS__ = [];
                    window.addEventListener('error', event => {
                        const resource = event.target?.src || event.target?.href;
                        window.__Z_SMOKE_ERRORS__.push(event.message || `Could not load ${resource}`);
                    }, true);
                    window.addEventListener('unhandledrejection', event => {
                        window.__Z_SMOKE_ERRORS__.push(String(event.reason));
                    });
                    """,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            ))
        }

        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1220, height: 800),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = appName
        window.contentMinSize = NSSize(width: 960, height: 550)
        window.contentView = view
        window.center()
        self.window = window

        if smokeDirectory != nil {
            smokeTimer = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
                self?.finishSmoke("FAIL: WebKit timed out.", status: EXIT_FAILURE)
            }
            window.orderFront(nil)
        } else {
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        }
        view.load(URLRequest(url: entryURL))
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard navigationAction.targetFrame?.isMainFrame == true,
              navigationAction.request.url == entryURL else {
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "save", message.frameInfo.isMainFrame,
              message.frameInfo.request.url == entryURL else {
            return
        }
        do {
            guard let json = message.body as? String else {
                throw CocoaError(.fileWriteInapplicableStringEncoding)
            }
            try store.save(json)
        } catch {
            NSLog("Mindwtr Z could not save tasks.json: %@", error.localizedDescription)
            message.webView?.evaluateJavaScript("window.dispatchEvent(new Event('saveerror'));")
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard smokeDirectory != nil else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.65) { [weak self] in
            self?.inspectSmoke(webView)
        }
    }

    private func inspectSmoke(_ webView: WKWebView) {
        let saved = store.loadAsScript()
        webView.evaluateJavaScript("""
            \(saved)
            JSON.stringify({
                stored: window.__Z_DATA__?.tasks?.length ?? -1,
                height: document.querySelector('.task-row')?.offsetHeight,
                title: document.title,
                tasks: document.querySelectorAll('.task-row').length,
                buttons: document.querySelectorAll('button').length,
                errors: window.__Z_SMOKE_ERRORS__
            })
            """) { [weak self] result, error in
            guard let self else { return }
            if let error {
                self.finishSmoke("FAIL: DOM inspection failed: \(error.localizedDescription)", status: EXIT_FAILURE)
                return
            }
            guard let result = result as? String,
                  let details = try? JSONSerialization.jsonObject(with: Data(result.utf8)) as? [String: Any],
                  let tasks = details["tasks"] as? Int,
                  let buttons = details["buttons"] as? Int,
                  let errors = details["errors"] as? [String] else {
                self.finishSmoke("FAIL: unexpected DOM result: \(String(describing: result))", status: EXIT_FAILURE)
                return
            }
            let passed = tasks == 8 && buttons > 0 && errors.isEmpty && (details["stored"] as? Int) == 20 && (details["height"] as? Int) == 36
            self.finishSmoke("\(passed ? "PASS" : "FAIL"): \(result)", status: passed ? EXIT_SUCCESS : EXIT_FAILURE)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if smokeDirectory != nil {
            finishSmoke("FAIL: could not start loading: \(error)", status: EXIT_FAILURE)
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if smokeDirectory != nil {
            finishSmoke("FAIL: page load failed: \(error)", status: EXIT_FAILURE)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if smokeDirectory != nil {
            finishSmoke("FAIL: WebKit content process terminated.", status: EXIT_FAILURE)
        }
    }

    private func finishSmoke(_ report: String, status: Int32) {
        smokeTimer?.invalidate()
        if let smokeDirectory {
            do {
                try FileManager.default.removeItem(at: smokeDirectory)
            } catch {
                fputs("Could not clean up smoke-test directory: \(error)\n", stderr)
            }
        }
        print(report)
        exit(status)
    }

    private func installMainMenu() {
        let menu = NSMenu()
        let applicationItem = NSMenuItem()
        menu.addItem(applicationItem)

        let applicationMenu = NSMenu(title: appName)
        applicationMenu.addItem(withTitle: "关于 \(appName)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        applicationMenu.addItem(.separator())
        applicationMenu.addItem(withTitle: "隐藏 \(appName)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = applicationMenu.addItem(withTitle: "隐藏其他", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        applicationMenu.addItem(withTitle: "显示全部", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        applicationMenu.addItem(.separator())
        applicationMenu.addItem(withTitle: "退出 \(appName)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        applicationItem.submenu = applicationMenu

        let editItem = NSMenuItem()
        menu.addItem(editItem)
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = editMenu.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "复制", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu

        let windowItem = NSMenuItem()
        menu.addItem(windowItem)
        let windowMenu = NSMenu(title: "窗口")
        windowMenu.addItem(withTitle: "关闭", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowItem.submenu = windowMenu

        NSApp.mainMenu = menu
        NSApp.windowsMenu = windowMenu
    }
}

let application = NSApplication.shared
let isSmokeTest = CommandLine.arguments.contains("--smoke-test")
let fileManager = FileManager.default
do {
    let directory: URL
    if isSmokeTest {
        directory = fileManager.temporaryDirectory.appendingPathComponent(
            "\(appIdentifier)-\(UUID().uuidString)", isDirectory: true
        )
        try fileManager.createDirectory(at: directory, withIntermediateDirectories: false)
    } else {
        directory = try fileManager.url(
            for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true
        ).appendingPathComponent(appIdentifier, isDirectory: true)
    }

    let delegate = AppDelegate(store: TaskStore(directory: directory), smokeDirectory: isSmokeTest ? directory : nil)
    application.setActivationPolicy(isSmokeTest ? .accessory : .regular)
    application.delegate = delegate
    withExtendedLifetime(delegate) {
        application.run()
    }
} catch {
    fputs("\(appName): \(error)\n", stderr)
    exit(EXIT_FAILURE)
}
