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
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { showRetry() }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { showRetry() }
    private func showRetry() {
        guard let url = lab, !retryShowing, presentedViewController == nil else { return }
        retryShowing = true
        let alert = UIAlertController(title: "ORLINE — الاتصال غير متاح", message: "لا يتم الانتقال إلى سجل آخر. أعد الاتصال بالمعمل الخاص.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "إعادة المحاولة", style: .default) { [weak self] _ in
            self?.retryShowing = false; self?.webView?.load(URLRequest(url: url))
        })
        alert.addAction(UIAlertAction(title: "إغلاق", style: .cancel) { [weak self] _ in self?.retryShowing = false })
        present(alert, animated: true)
    }
}
