package com.cubetown.live;

import android.app.*;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import com.pedro.common.ConnectChecker;
import com.pedro.library.rtmp.RtmpDisplay;

public class LiveService extends Service implements ConnectChecker {
  interface Listener { void on(String text); }
  static Listener listener;
  private RtmpDisplay display;

  private void status(String s) { if (listener != null) listener.on(s); }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    if (i == null || "stop".equals(i.getAction())) { stopSelf(); return START_NOT_STICKY; }
    if (Build.VERSION.SDK_INT >= 26)
      getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("live", "Siaran LIVE", NotificationManager.IMPORTANCE_LOW));
    Notification n = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "live") : new Notification.Builder(this))
      .setContentTitle("Cubetown sedang LIVE")
      .addAction(android.R.drawable.ic_media_pause, "Hentikan siaran", PendingIntent.getService(this, 0, new Intent(this, LiveService.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)).setSmallIcon(android.R.drawable.presence_video_online).build();
    try {
      if (Build.VERSION.SDK_INT >= 30) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION | ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
      else startForeground(7, n);
      if (display != null && display.isStreaming()) return START_NOT_STICKY;
      display = new RtmpDisplay(getApplicationContext(), true, this);
      display.setIntentResult(i.getIntExtra("code", 0), (Intent) i.getParcelableExtra("data"));
      int dpi = getResources().getDisplayMetrics().densityDpi;
      // mikrofon: menangkap suara game dari speaker + suara kamu
      if (display.prepareAudio(128000, 44100, true, false, false) && display.prepareVideo(720, 1280, 30, 2500000, 0, dpi))
        display.startStream(i.getStringExtra("url"));
      else { status("HP tidak mendukung encoder"); stopSelf(); }
    } catch (Exception e) { status("error: " + e.getMessage()); stopSelf(); }
    return START_NOT_STICKY;
  }
  @Override public void onDestroy() {
    if (display != null && display.isStreaming()) display.stopStream();
    status("siaran berhenti");
    super.onDestroy();
  }
  @Override public IBinder onBind(Intent i) { return null; }
  @Override public void onConnectionStarted(String url) { status("menyambung…"); }
  @Override public void onConnectionSuccess() { status("LIVE tersiar"); }
  @Override public void onConnectionFailed(String reason) { status("gagal: " + reason); stopSelf(); }
  @Override public void onNewBitrate(long bitrate) {}
  @Override public void onDisconnect() { status("terputus"); }
  @Override public void onAuthError() { status("stream key ditolak"); stopSelf(); }
  @Override public void onAuthSuccess() {}
}
