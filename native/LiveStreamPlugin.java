package com.cubetown.live;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name = "LiveStream", permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) })
public class LiveStreamPlugin extends Plugin {
  @PluginMethod public void start(PluginCall call) {
    if (getPermissionState("mic") != PermissionState.GRANTED) requestPermissionForAlias("mic", call, "micDone");
    else ask(call);
  }
  @PermissionCallback private void micDone(PluginCall call) {
    if (getPermissionState("mic") == PermissionState.GRANTED) ask(call); else call.reject("Izin mikrofon ditolak");
  }
  private void ask(PluginCall call) {
    MediaProjectionManager m = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
    startActivityForResult(call, m.createScreenCaptureIntent(), "captured");
  }
  @ActivityCallback private void captured(PluginCall call, ActivityResult r) {
    if (call == null) return;
    if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null) { call.reject("Izin rekam layar ditolak"); return; }
    LiveService.listener = text -> { JSObject o = new JSObject(); o.put("text", text); notifyListeners("status", o); };
    Intent i = new Intent(getContext(), LiveService.class)
      .putExtra("code", r.getResultCode()).putExtra("data", r.getData()).putExtra("url", call.getString("url"));
    ContextCompat.startForegroundService(getContext(), i);
    call.resolve();
  }
  @PluginMethod public void fullscreen(PluginCall call) {
    boolean on = call.getBoolean("on", true);
    getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).setFull(on));
    call.resolve();
  }
  @PluginMethod public void stop(PluginCall call) {
    getContext().stopService(new Intent(getContext(), LiveService.class));
    call.resolve();
  }
}
