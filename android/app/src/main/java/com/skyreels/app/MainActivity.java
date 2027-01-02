package com.skyreels.app;

import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlertsPlugin.class);
        super.onCreate(savedInstanceState);
        useFastestScreenMode();
    }

    /** Many phones draw an app like this one 60 times a second on a 90 or 120 Hz screen, unless it asks for more. */
    @SuppressWarnings("deprecation")
    private void useFastestScreenMode() {
        Display display = getWindowManager().getDefaultDisplay();
        Display.Mode now = display.getMode();
        Display.Mode best = now;
        for (Display.Mode mode : display.getSupportedModes()) {
            boolean sameSize = mode.getPhysicalWidth() == now.getPhysicalWidth() && mode.getPhysicalHeight() == now.getPhysicalHeight();
            if (sameSize && mode.getRefreshRate() > best.getRefreshRate()) best = mode;
        }
        WindowManager.LayoutParams params = getWindow().getAttributes();
        params.preferredDisplayModeId = best.getModeId();
        getWindow().setAttributes(params);
        if (Build.VERSION.SDK_INT >= 35 && bridge != null) {
            bridge.getWebView().setRequestedFrameRate(View.REQUESTED_FRAME_RATE_CATEGORY_HIGH);
        }
    }

    /** Turning the volume up tells the page, which turns the videos' sound on. The volume still changes. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_VOLUME_UP && event.getAction() == KeyEvent.ACTION_DOWN && bridge != null) {
            bridge.triggerWindowJSEvent("skyreelsvolumeup");
        }
        return super.dispatchKeyEvent(event);
    }
}
