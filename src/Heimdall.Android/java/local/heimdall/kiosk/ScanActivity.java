package local.heimdall.kiosk;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.Camera;
import android.os.Bundle;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Button;
import android.view.Gravity;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import java.util.*;
import java.util.concurrent.*;

/** Local-only decoder: camera frames are never persisted or sent to the network. */
public final class ScanActivity extends Activity implements SurfaceHolder.Callback {
    private Camera camera;
    private SurfaceView preview;
    private TextView status;
    private boolean surfaceReady;
    private volatile boolean decoding, paused = true;
    private long lastFrame;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout layout=new FrameLayout(this); preview=new SurfaceView(this); preview.getHolder().addCallback(this);
        layout.addView(preview,new FrameLayout.LayoutParams(-1,-1));
        status=new TextView(this); status.setText("Aim at the QR in Windows Companion. Camera frames stay on this device.");
        status.setTextColor(0xffffffff); status.setTextSize(18); status.setBackgroundColor(0xcc071512);status.setPadding(18,18,18,18);
        layout.addView(status,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
        Button cancel=new Button(this);cancel.setText("Cancel scan");cancel.setOnClickListener(v -> finish());
        layout.addView(cancel,new FrameLayout.LayoutParams(-1,(int)(56*getResources().getDisplayMetrics().density),Gravity.BOTTOM));setContentView(layout);
        if(android.os.Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            layout.setOnApplyWindowInsetsListener((view,insets)->{
                android.graphics.Insets safe=insets.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout());
                view.setPadding(safe.left,safe.top,safe.right,safe.bottom);return insets;
            });
            layout.requestApplyInsets();
        }
        if (checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{android.Manifest.permission.CAMERA},1211);
    }
    @Override public void onRequestPermissionsResult(int request,String[] names,int[] results) {
        super.onRequestPermissionsResult(request,names,results);
        if(request==1211 && results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED) startCamera();
        else { status.setText("Camera permission was declined. Cancel and choose a QR image instead."); }
    }
    @Override protected void onResume(){super.onResume();paused=false;startCamera();}
    @Override protected void onPause(){paused=true;releaseCamera();super.onPause();}
    @Override protected void onDestroy(){worker.shutdownNow();super.onDestroy();}
    @Override public void surfaceCreated(SurfaceHolder holder){surfaceReady=true;startCamera();}
    @Override public void surfaceChanged(SurfaceHolder holder,int format,int width,int height){}
    @Override public void surfaceDestroyed(SurfaceHolder holder){surfaceReady=false;releaseCamera();}
    private void releaseCamera(){Camera old=camera;camera=null;if(old!=null){try{old.setPreviewCallback(null);old.stopPreview();}catch(RuntimeException ignored){}finally{old.release();}}}
    private void startCamera(){
        if(paused || !surfaceReady || camera!=null || checkSelfPermission(android.Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) return;
        try {
            int id=0;Camera.CameraInfo info=new Camera.CameraInfo();
            for(int i=0;i<Camera.getNumberOfCameras();i++){Camera.getCameraInfo(i,info);if(info.facing==Camera.CameraInfo.CAMERA_FACING_BACK){id=i;break;}}
            Camera.getCameraInfo(id,info);camera=Camera.open(id);Camera.Parameters p=camera.getParameters();
            Camera.Size size=null;
            for(Camera.Size candidate:p.getSupportedPreviewSizes()) if(candidate.width>=640 && candidate.width<=1280 && (size==null || candidate.width*candidate.height<size.width*size.height)) size=candidate;
            if(size==null)size=p.getSupportedPreviewSizes().get(0);
            p.setPreviewSize(size.width,size.height);p.setPreviewFormat(android.graphics.ImageFormat.NV21);
            if(p.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            camera.setParameters(p);
            int degrees=getWindowManager().getDefaultDisplay().getRotation()*90;
            int rotation=info.facing==Camera.CameraInfo.CAMERA_FACING_FRONT?(360-(info.orientation+degrees)%360)%360:(info.orientation-degrees+360)%360;
            camera.setDisplayOrientation(rotation);camera.setPreviewDisplay(preview.getHolder());
            final int width=size.width,height=size.height;
            camera.setPreviewCallback((bytes,c) -> {
                long now=System.currentTimeMillis();if(paused || decoding || now-lastFrame<250)return;lastFrame=now;decoding=true;
                byte[] frame=Arrays.copyOf(bytes,bytes.length);
                worker.execute(() -> {
                    try {
                        PlanarYUVLuminanceSource source=new PlanarYUVLuminanceSource(frame,width,height,0,0,width,height,false);
                        Map<DecodeHintType,Object> hints=new EnumMap<>(DecodeHintType.class);hints.put(DecodeHintType.POSSIBLE_FORMATS,Collections.singletonList(BarcodeFormat.QR_CODE));hints.put(DecodeHintType.TRY_HARDER,true);
                        String value=new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(source)),hints).getText();
                        LinkOffer.parse(value,System.currentTimeMillis());
                        runOnUiThread(() -> {if(!paused && !isFinishing()){setResult(RESULT_OK,new Intent().putExtra("link",value));finish();}});
                    } catch(Exception invalid) { /* Continue scanning; invalid QR data is never logged. */ }
                    finally { decoding=false; }
                });
            });camera.startPreview();
        }catch(Exception unavailable){releaseCamera();status.setText("Camera unavailable. Cancel and choose a QR image instead.");}
    }
}
