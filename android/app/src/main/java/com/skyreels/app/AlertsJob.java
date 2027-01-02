package com.skyreels.app;

import android.annotation.SuppressLint;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Looks for news every 15 minutes (the least Android allows) or when the phone finds it a good moment. With the app closed it opens
 * alerts.html out of sight: the app's own code, so the account's session stays in one place, "Sign in with Bluesky" too.
 */
public class AlertsJob extends JobService {

    private static final int ID = 1;
    private static final long EVERY_MS = 15 * 60_000;
    private static final int LONGEST_MS = 90_000;
    private static final String HOST = "localhost";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable giveUp = () -> finish("[]");
    private JobParameters job;
    private WebView page;

    static void schedule(Context context) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler.getPendingJob(ID) != null) return;
        scheduler.schedule(
            new JobInfo.Builder(ID, new ComponentName(context, AlertsJob.class))
                .setPeriodic(EVERY_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build()
        );
    }

    static void cancel(Context context) {
        context.getSystemService(JobScheduler.class).cancel(ID);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        if (!Alerts.isOn(this) || !Alerts.isAllowed(this)) return false;
        job = params;
        main.postDelayed(giveUp, LONGEST_MS);
        if (AlertsPlugin.ask(this::finish)) return true;
        try {
            openPage();
        } catch (RuntimeException e) {
            // The phone is updating its WebView, for one: next time.
            Log.w("SkyReels", "No page to look for news with", e);
            finish("[]");
        }
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        job = null;
        close();
        return false;
    }

    @Override
    public void onDestroy() {
        job = null;
        close();
        super.onDestroy();
    }

    /** On the main thread, once. */
    private void finish(String alerts) {
        JobParameters done = job;
        if (done == null) return;
        job = null;
        close();
        new Thread(() -> {
            try {
                Alerts.show(getApplicationContext(), alerts);
            } finally {
                jobFinished(done, false);
            }
        }).start();
    }

    private void close() {
        main.removeCallbacks(giveUp);
        if (page != null) page.destroy();
        page = null;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void openPage() {
        page = new WebView(getApplicationContext());
        page.getSettings().setJavaScriptEnabled(true);
        page.getSettings().setDomStorageEnabled(true);
        page.addJavascriptInterface(new Answer(), "SkyReelsAlerts");
        page.setWebViewClient(
            new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    return file(request.getUrl());
                }

                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    finish("[]");
                    return true;
                }
            }
        );
        // The app's service worker asks for its files by itself; the app sets its own again when it opens.
        ServiceWorkerController.getInstance().setServiceWorkerClient(
            new ServiceWorkerClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    return file(request.getUrl());
                }
            }
        );
        page.loadUrl("https://" + HOST + "/alerts.html");
    }

    /** What the hidden page calls with its answer. */
    private final class Answer {

        @JavascriptInterface
        public void done(String alerts) {
            main.post(() -> finish(alerts));
        }
    }

    /** The app's own files, at the same address the app gives them (Capacitor's); everything else goes to the network. */
    private WebResourceResponse file(Uri address) {
        if (!HOST.equals(address.getHost()) || address.getPath() == null) return null;
        String path = address.getPath();
        String type = typeOf(path.substring(path.lastIndexOf('.') + 1));
        try {
            InputStream in = getApplicationContext().getAssets().open("public" + path);
            return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, in);
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String typeOf(String ending) {
        switch (ending) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "svg": return "image/svg+xml";
            case "wasm": return "application/wasm";
            default: return "application/octet-stream";
        }
    }
}
