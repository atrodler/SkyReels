package com.skyreels.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.function.Consumer;

/** The phone's notifications, asked by the page (src/services/phoneAlerts.ts). */
@CapacitorPlugin(name = "Alerts", permissions = @Permission(alias = AlertsPlugin.ALERTS, strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class AlertsPlugin extends Plugin {

    static final String ALERTS = "alerts";
    /** The app's own page, while there is one: it looks for news itself, so the account's session is used from one place only. */
    private static AlertsPlugin live;
    private boolean isInFront;
    private Consumer<String> waiting;

    @Override
    public void load() {
        live = this;
        if (Alerts.isOn(getContext())) AlertsJob.schedule(getContext());
    }

    /** True if the app is open, in front or behind. In front there is nothing to tell; behind, its page is asked. */
    static boolean ask(Consumer<String> answer) {
        AlertsPlugin app = live;
        if (app == null) return false;
        if (app.isInFront || !app.hasListeners("check")) {
            answer.accept("[]");
            return true;
        }
        app.waiting = answer;
        app.notifyListeners("check", new JSObject());
        return true;
    }

    @PluginMethod
    public void done(PluginCall call) {
        String alerts = call.getString("alerts", "[]");
        getActivity().runOnUiThread(() -> {
            Consumer<String> answer = waiting;
            waiting = null;
            if (answer != null) answer.accept(alerts);
        });
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("on", Alerts.isOn(getContext()) && Alerts.isAllowed(getContext())));
    }

    @PluginMethod
    public void setOn(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        if (on && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState(ALERTS) != PermissionState.GRANTED) {
            requestPermissionForAlias(ALERTS, call, "allowed");
            return;
        }
        set(call, on);
    }

    @PermissionCallback
    private void allowed(PluginCall call) {
        set(call, true);
    }

    private void set(PluginCall call, boolean wanted) {
        boolean on = wanted && Alerts.isAllowed(getContext());
        Alerts.setOn(getContext(), on);
        if (on) AlertsJob.schedule(getContext());
        else {
            AlertsJob.cancel(getContext());
            Alerts.clear(getContext(), "");
        }
        call.resolve(new JSObject().put("on", on));
    }

    @PluginMethod
    public void clear(PluginCall call) {
        JSArray tags = call.getArray("tags", new JSArray());
        for (int i = 0; i < tags.length(); i++) Alerts.clear(getContext(), tags.optString(i));
        call.resolve();
    }

    /** A tap on an alert; the page is told when it is ready to listen. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        String target = intent.getStringExtra(Alerts.TARGET);
        // Opened again from the list of recent apps, Android repeats the one it was opened with.
        boolean isRepeated = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        intent.removeExtra(Alerts.TARGET);
        if (target != null && !isRepeated) notifyListeners("opened", new JSObject().put("target", target), true);
    }

    @Override
    protected void handleOnResume() {
        isInFront = true;
    }

    @Override
    protected void handleOnPause() {
        isInFront = false;
    }

    @Override
    protected void handleOnDestroy() {
        if (live == this) live = null;
    }
}
