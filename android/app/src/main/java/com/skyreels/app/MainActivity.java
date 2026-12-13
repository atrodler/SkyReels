package com.skyreels.app;

import android.view.KeyEvent;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** Turning the volume up tells the page, which turns the videos' sound on. The volume still changes. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_VOLUME_UP && event.getAction() == KeyEvent.ACTION_DOWN && bridge != null) {
            bridge.triggerWindowJSEvent("skyreelsvolumeup");
        }
        return super.dispatchKeyEvent(event);
    }
}
