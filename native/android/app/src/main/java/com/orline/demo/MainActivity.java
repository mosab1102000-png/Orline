package com.orline.demo;
import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.graphics.Color;
import android.net.Uri;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;
import android.webkit.WebSettings;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private WebView web;
    private Uri labOrigin;
    private boolean connected, retryShowing;
    private int port(Uri u) { return u.getPort() == -1 ? 443 : u.getPort(); }
    private boolean sameOrigin(Uri u) {
        return u != null && labOrigin != null && "https".equals(u.getScheme()) &&
            u.getHost() != null && u.getHost().equalsIgnoreCase(labOrigin.getHost()) &&
            port(u) == port(labOrigin) && u.getUserInfo() == null;
    }
    private void loadLab() { web.loadUrl(labOrigin.toString()); }
    private void showRetry() {
        if (retryShowing || isFinishing()) return; retryShowing = true;
        new AlertDialog.Builder(this).setTitle("ORLINE — الاتصال غير متاح")
            .setMessage("أعد الاتصال بمعمل HTTPS الخاص. لن يتحول التطبيق إلى سجل مختلف.")
            .setPositiveButton("إعادة المحاولة", (d,w) -> loadLab())
            .setNegativeButton("إغلاق", (d,w) -> finish())
            .setOnDismissListener(d -> retryShowing=false).show();
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            String configured = BuildConfig.ORLINE_SERVER_URL.trim();
            connected = !configured.isEmpty();
            if (connected) {
                labOrigin = Uri.parse(configured);
                if (!sameOrigin(labOrigin) || labOrigin.getQuery()!=null || labOrigin.getFragment()!=null ||
                    !(labOrigin.getPath()==null || labOrigin.getPath().isEmpty() || "/".equals(labOrigin.getPath())))
                    throw new IllegalArgumentException("Invalid private lab HTTPS origin");
            }
            web = new WebView(this);
            web.setBackgroundColor(Color.rgb(14,16,20));
            WebSettings settings=web.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setBlockNetworkLoads(!connected);
            web.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri u=request.getUrl();return connected ? !sameOrigin(u) : !"https://orline.local/".equals(u.toString());
                }
                @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                    if(connected && req.isForMainFrame())showRetry();
                }
            });
            setContentView(web);
            if (connected) loadLab();
            else try (InputStream in=getAssets().open("ORLINE_Demo.html");ByteArrayOutputStream out=new ByteArrayOutputStream()) {
                byte[] buf=new byte[8192];int n;while((n=in.read(buf))>=0)out.write(buf,0,n);
                web.loadDataWithBaseURL("https://orline.local/",out.toString(StandardCharsets.UTF_8.name()),"text/html","UTF-8",null);
            }
        } catch(Exception e) {
            TextView failure=new TextView(this);failure.setText("ORLINE — تعذر تشغيل إعداد المعمل");failure.setTextColor(Color.WHITE);setContentView(failure);
        }
    }
    @Override protected void onDestroy(){if(web!=null)web.destroy();super.onDestroy();}
}
