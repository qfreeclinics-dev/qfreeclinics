package in.clinictoken.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/** A full-screen browser window that shows the QFree Clinics site. */
public class MainActivity extends Activity {
  private WebView web;
  private ValueCallback<Uri[]> filePick;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    web.addJavascriptInterface(new Share(), "ClinicApp");
    final String host = Uri.parse(BuildUrl.URL).getHost();
    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (host.equals(r.getUrl().getHost())) return false;
        // phone numbers, maps and other sites open in their own apps
        try {
          startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
        } catch (ActivityNotFoundException ignored) {
        }
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      // clinic logo and doctor photo upload
      @Override
      public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (filePick != null) filePick.onReceiveValue(null);
        filePick = cb;
        try {
          startActivityForResult(p.createIntent(), 1);
        } catch (ActivityNotFoundException e) {
          filePick = null;
          return false;
        }
        return true;
      }
    });
    if (state == null || web.restoreState(state) == null) web.loadUrl(BuildUrl.URL);
  }

  /** Called by the site (components/shareQr.ts) to send the QR picture to WhatsApp. */
  private class Share {
    @JavascriptInterface
    public void shareImage(String base64Png, String text) {
      try (FileOutputStream out = new FileOutputStream(new File(getCacheDir(), ShareProvider.FILE))) {
        out.write(Base64.decode(base64Png, Base64.DEFAULT));
      } catch (IOException | IllegalArgumentException e) {
        return;
      }
      Intent send = new Intent(Intent.ACTION_SEND);
      send.setType("image/png");
      send.putExtra(Intent.EXTRA_STREAM, ShareProvider.URI);
      send.putExtra(Intent.EXTRA_TEXT, text);
      send.setClipData(ClipData.newRawUri("QR", ShareProvider.URI));
      send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      // WhatsApp, else WhatsApp Business, else let the person pick an app
      for (String app : new String[] {"com.whatsapp", "com.whatsapp.w4b"}) {
        try {
          startActivity(new Intent(send).setPackage(app));
          return;
        } catch (ActivityNotFoundException ignored) {
        }
      }
      startActivity(Intent.createChooser(send, "Share QR"));
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent data) {
    if (request != 1 || filePick == null) return;
    filePick.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
    filePick = null;
  }

  @Override
  protected void onSaveInstanceState(Bundle state) {
    super.onSaveInstanceState(state);
    web.saveState(state);
  }

  @Override
  public void onBackPressed() {
    if (web.canGoBack()) web.goBack();
    else super.onBackPressed();
  }
}
