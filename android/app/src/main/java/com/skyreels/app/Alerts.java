package com.skyreels.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.Instant;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Draws the phone's notifications: what they say comes written from the page (src/services/alertCheck.ts). */
final class Alerts {

    static final String TARGET = "com.skyreels.app.TARGET";
    private static final String ON = "on";
    private static final String GROUP = "skyreels";
    private static final String SUMMARY = "summary";
    private static final int ID = 1;
    private static final int PICTURE_MS = 8_000;

    private Alerts() {}

    static boolean isOn(Context context) {
        return context.getSharedPreferences("alerts", Context.MODE_PRIVATE).getBoolean(ON, false);
    }

    static void setOn(Context context, boolean on) {
        context.getSharedPreferences("alerts", Context.MODE_PRIVATE).edit().putBoolean(ON, on).apply();
    }

    private static NotificationManager manager(Context context) {
        return context.getSystemService(NotificationManager.class);
    }

    static boolean isAllowed(Context context) {
        return manager(context).areNotificationsEnabled();
    }

    /** Takes away those whose tag starts like this, and their heading with the last one. */
    static void clear(Context context, String start) {
        NotificationManager manager = manager(context);
        int left = 0;
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            String tag = shown.getTag();
            if (tag == null || tag.equals(SUMMARY)) continue;
            if (tag.startsWith(start)) manager.cancel(tag, ID);
            else left++;
        }
        if (left == 0) manager.cancel(SUMMARY, ID);
    }

    /** Asks for each one's picture: never on the main thread. */
    static void show(Context context, String written) {
        if (!isOn(context) || !isAllowed(context)) return;
        try {
            JSONArray alerts = new JSONArray(written);
            if (alerts.length() == 0) return;
            NotificationManager manager = manager(context);
            makeChannels(manager);
            // The newest last: it ends on top.
            for (int i = alerts.length() - 1; i >= 0; i--) {
                JSONObject alert = alerts.getJSONObject(i);
                manager.notify(alert.getString("tag"), ID, draw(context, alert));
            }
            // Android folds them together under this one when there are several.
            manager.notify(SUMMARY, ID, builder(context, "activity").setGroupSummary(true).setContentIntent(open(context, SUMMARY, null)).build());
        } catch (JSONException e) {
            Log.w("SkyReels", "Alerts not understood", e);
        }
    }

    private static Notification draw(Context context, JSONObject alert) throws JSONException {
        String body = alert.optString("body");
        Notification.Builder builder = builder(context, alert.getString("channel"))
            .setContentTitle(alert.getString("title"))
            .setContentIntent(open(context, alert.getString("tag"), alert.getJSONObject("opens").toString()))
            .setShowWhen(true);
        // Before Android 8 there are no channels: the sound is set here.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) builder.setWhen(Instant.parse(alert.getString("at")).toEpochMilli());
        else builder.setDefaults(Notification.DEFAULT_ALL);
        if (!body.isEmpty()) builder.setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body));
        Bitmap picture = picture(alert.optString("picture"));
        if (picture != null) builder.setLargeIcon(picture);
        return builder.build();
    }

    @SuppressWarnings("deprecation")
    private static Notification.Builder builder(Context context, String channel) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(context, channel) : new Notification.Builder(context);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) builder.setGroupAlertBehavior(Notification.GROUP_ALERT_CHILDREN);
        return builder.setSmallIcon(R.drawable.ic_alert).setColor(0xFF2563EB).setGroup(GROUP).setAutoCancel(true);
    }

    private static PendingIntent open(Context context, String tag, String target) {
        Intent intent = new Intent(context, MainActivity.class).setAction("com.skyreels.app.OPEN").setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (target != null) intent.putExtra(TARGET, target);
        return PendingIntent.getActivity(context, tag.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void makeChannels(NotificationManager manager) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        manager.createNotificationChannel(new NotificationChannel("messages", "Messages", NotificationManager.IMPORTANCE_DEFAULT));
        manager.createNotificationChannel(new NotificationChannel("talk", "Replies, mentions and quotes", NotificationManager.IMPORTANCE_DEFAULT));
        manager.createNotificationChannel(new NotificationChannel("activity", "Likes, followers and the rest", NotificationManager.IMPORTANCE_DEFAULT));
    }

    /** Someone's picture, round; none if it can't be had soon. */
    private static Bitmap picture(String address) {
        if (!address.startsWith("https://")) return null;
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(address).openConnection();
            connection.setConnectTimeout(PICTURE_MS);
            connection.setReadTimeout(PICTURE_MS);
            Bitmap square;
            try (InputStream in = connection.getInputStream()) {
                square = BitmapFactory.decodeStream(in);
            }
            if (square == null) return null;
            int size = 192;
            BitmapShader shader = new BitmapShader(square, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            Matrix fit = new Matrix();
            float scale = (float) size / Math.min(square.getWidth(), square.getHeight());
            fit.setScale(scale, scale);
            fit.postTranslate((size - square.getWidth() * scale) / 2, (size - square.getHeight() * scale) / 2);
            shader.setLocalMatrix(fit);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
            paint.setShader(shader);
            Bitmap round = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            new Canvas(round).drawCircle(size / 2f, size / 2f, size / 2f, paint);
            return round;
        } catch (Exception e) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
