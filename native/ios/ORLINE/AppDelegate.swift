import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let w = UIWindow(frame: UIScreen.main.bounds)
        w.rootViewController = ORLINEViewController()
        w.makeKeyAndVisible()
        window = w
        return true
    }
}

final class ORLINEViewController: UIViewController, WKNavigationDelegate {
    private var webView: WKWebView?
    private var lab: URL?
    private var offline: URL?
    private var retryShowing = false
    private var lastStatus: Int?
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 14/255, green: 16/255, blue: 20/255, alpha: 1)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.translatesAutoresizingMaskIntoConstraints = false
        web.isOpaque = false
        web.backgroundColor = view.backgroundColor
        #if DEBUG
        // Debug builds only: lets Safari Web Inspector attach for simulator checks. Release builds stay closed.
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        webView = web
        let raw = (Bundle.main.object(forInfoDictionaryKey: "ORLINE_SERVER_URL") as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if !raw.isEmpty {
            guard let c = URLComponents(string: raw), c.scheme == "https", c.host != nil,
                  c.user == nil, c.password == nil, c.query == nil, c.fragment == nil,
                  c.path.isEmpty || c.path == "/", let url = c.url else {
                web.loadHTMLString("<h2>ORLINE — إعداد رابط HTTPS غير صالح</h2>", baseURL: nil)
                return
            }
            lab = url
            web.load(URLRequest(url: url))
        } else if let url = Bundle.main.url(forResource: "ORLINE_Demo", withExtension: "html") {
            offline = url
            web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        } else {
            web.loadHTMLString("<h2>ORLINE — Demo asset missing</h2>", baseURL: nil)
        }
    }
    private func sameOrigin(_ url: URL, _ origin: URL) -> Bool {
        return url.scheme == "https" && url.host?.lowercased() == origin.host?.lowercased()
            && (url.port ?? 443) == (origin.port ?? 443) && url.user == nil && url.password == nil
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if let lab = lab { decisionHandler(sameOrigin(url, lab) ? .allow : .cancel) }
        else { decisionHandler(url == offline || url.scheme == "about" ? .allow : .cancel) }
    }
    // Connected mode: a server error page (HTTP >= 400) for the main document is not shown as if it were the app.
    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if lab != nil, navigationResponse.isForMainFrame, let http = navigationResponse.response as? HTTPURLResponse {
            lastStatus = http.statusCode
            if http.statusCode >= 400 {
                trace("retry status=\(http.statusCode)")
                decisionHandler(.cancel)
                showRetry(status: http.statusCode)
                return
            }
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        trace("loaded status=\(lastStatus.map(String.init) ?? "local")")
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }
    // A blank white screen after the web content process is killed (memory pressure) is reloaded instead of left stuck.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        trace("content-process-terminated")
        if let url = lab { webView.load(URLRequest(url: url)) }
        else if let url = offline { webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent()) }
    }
    private func failed(_ error: Error) {
        let e = error as NSError
        // Our own cancellations (blocked link, cancelled error response, superseded load) are not connection failures.
        if (e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled) || (e.domain == "WebKitErrorDomain" && e.code == 102) {
            trace("ignored error=\(e.domain)#\(e.code)")
            return
        }
        trace("retry error=\(e.domain)#\(e.code)")
        showRetry(status: nil)
    }
    private func trace(_ event: String) {
        #if DEBUG
        // Debug-only marker for simulator evidence: event names and status codes only, never URLs, input or page content.
        NSLog("ORLINE_NATIVE %@", event)
        FileHandle.standardError.write(Data(("ORLINE_NATIVE " + event + "\n").utf8))
        #endif
    }
    private func showRetry(status: Int?) {
        guard let url = lab, !retryShowing, presentedViewController == nil else { return }
        retryShowing = true
        let detail = status.map { " (رمز الخادم: \($0))" } ?? ""
        let alert = UIAlertController(title: "ORLINE — الاتصال غير متاح", message: "لا يتم الانتقال إلى سجل آخر. أعد الاتصال بالمعمل الخاص." + detail, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "إعادة المحاولة", style: .default) { [weak self] _ in
            self?.retryShowing = false; self?.webView?.load(URLRequest(url: url))
        })
        alert.addAction(UIAlertAction(title: "إغلاق", style: .cancel) { [weak self] _ in self?.retryShowing = false })
        present(alert, animated: true)
    }
}
