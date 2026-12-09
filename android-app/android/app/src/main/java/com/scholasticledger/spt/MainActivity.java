package com.scholasticledger.spt;

import android.content.Context;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new SPTAndroidBridge(), "SPTAndroidBridge");
        }
    }

    public class SPTAndroidBridge {
        @JavascriptInterface
        public void printPage(final String jobName) {
            runOnUiThread(() -> {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) return;
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) return;
                String safeTitle = (jobName == null || jobName.trim().isEmpty()) ? "Student Progress" : jobName.trim();
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(safeTitle);
                printManager.print(safeTitle, adapter, new PrintAttributes.Builder().build());
            });
        }
    }
}
