package com.z2846852.better;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.content.pm.PackageManager;
import android.os.Build;
import android.location.Location;
import android.location.Address;
import android.location.Geocoder;
import android.location.LocationManager;
import android.location.Criteria;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.widget.*;
import org.osmdroid.config.Configuration;
import org.osmdroid.events.MapListener;
import org.osmdroid.events.ScrollEvent;
import org.osmdroid.events.ZoomEvent;
import org.osmdroid.tileprovider.tilesource.TileSourceFactory;
import org.osmdroid.util.GeoPoint;
import org.osmdroid.views.MapView;
import java.io.File;
import java.util.Locale;
import java.util.List;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.Date;

/**
 * Foreground-only Android developer location test.
 * Uses the documented test-provider API and the system's explicit mock-app
 * authorization. Test locations retain Android's mock flag. No detection
 * bypass, background service, credentials, or real-location collection.
 * Remove the provider when leaving the screen.
 */
public final class LocationTestActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private MapView map;
    private final ExecutorService searchExecutor=Executors.newSingleThreadExecutor();
    private boolean searching;
    private SharedPreferences mapState;
    private static final int READBACK_PERMISSION = 42;
    private TextView coordinates, status, readback;
    private boolean readbackRequested;
    private long testStartNanos;
    private final SimpleDateFormat clock = new SimpleDateFormat("HH:mm:ss", Locale.getDefault());
    private LocationManager manager;
    private boolean active, ownsProvider;
    private double selectedLat, selectedLon, testLat, testLon;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!active) return;
            try {
                Location point = new Location(LocationManager.GPS_PROVIDER);
                point.setLatitude(testLat);
                point.setLongitude(testLon);
                point.setAccuracy(5f);
                point.setTime(System.currentTimeMillis());
                point.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
                manager.setTestProviderLocation(LocationManager.GPS_PROVIDER, point);
                refreshReadback();
                handler.postDelayed(this, 1000);
            } catch (RuntimeException e) {
                stopTest("测试失败，请检查开发者选项中的模拟位置应用授权");
            }
        }
    };

    private int dp(float v) { return Ui.dp(this,v); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        mapState=getSharedPreferences("location_test_viewport",MODE_PRIVATE);
        manager=(LocationManager)getSystemService(LOCATION_SERVICE);
        Configuration.getInstance().setUserAgentValue("BetterGame-LocationTest/1.0 (https://github.com/z2846852/bettergame)");
        Configuration.getInstance().setOsmdroidBasePath(new File(getCacheDir(),"location-test-map"));
        Configuration.getInstance().setOsmdroidTileCache(new File(getCacheDir(),"location-test-map/tiles"));
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(10),dp(8),dp(10),dp(8));
        setContentView(root);
        TextView title=new TextView(this);
        title.setText("模拟定位 · 开发测试");
        title.setTextSize(21);
        root.addView(title);
        status=new TextView(this);
        status.setText("未启动；离开此页自动停止");
        root.addView(status);
        readback=new TextView(this);
        readback.setText("系统回读：未开启");
        root.addView(readback);
        LinearLayout searchRow=new LinearLayout(this);root.addView(searchRow);
        button(searchRow,"搜索地点 / 地址",v->searchPlace());
        button(searchRow,"系统回读",v->enableReadback());
        FrameLayout frame=new FrameLayout(this);
        map=new MapView(this);
        map.setTileSource(TileSourceFactory.MAPNIK);
        map.setMultiTouchControls(true);
        map.setVerticalMapRepetitionEnabled(false);
        frame.addView(map,new FrameLayout.LayoutParams(-1,-1));
        TextView cross=new TextView(this);
        cross.setText("⊕");
        cross.setTextColor(Color.RED);
        cross.setTextSize(36);
        cross.setGravity(Gravity.CENTER);
        cross.setContentDescription("地图选点中心");
        frame.addView(cross,new FrameLayout.LayoutParams(dp(48),dp(48),Gravity.CENTER));
        TextView attribution=new TextView(this);
        attribution.setText("© OpenStreetMap contributors");
        attribution.setTextColor(Color.BLACK);
        attribution.setBackgroundColor(0xDFFFFFFF);
        attribution.setTextSize(11);
        frame.addView(attribution,new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.END));
        root.addView(frame,new LinearLayout.LayoutParams(-1,0,1));
        coordinates=new TextView(this);
        coordinates.setTextSize(17);
        root.addView(coordinates);
        LinearLayout row=new LinearLayout(this);root.addView(row);
        button(row,"输入坐标",v->editPoint());
        button(row,"开发者选项",v->{
            try { startActivity(new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)); }
            catch (RuntimeException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
        });
        LinearLayout actions=new LinearLayout(this);root.addView(actions);
        button(actions,"开始 / 更新测试",v->startTest());
        button(actions,"停止 / 恢复",v->stopTest("已停止测试"));
        LinearLayout places=new LinearLayout(this);root.addView(places);
        button(places,"历史",v->showPlaces("history","历史测试位置"));
        button(places,"收藏",v->showPlaces("favorites","收藏地点"));
        button(places,"收藏此处",v->favoritePoint());
        TextView help=new TextView(this);
        help.setText("仅用于获授权的定位开发测试。拖动地图只预览坐标；首次需在系统开发者选项选择 Game。返回、锁屏或离开页面即停止。");
        root.addView(help);
        map.getController().setZoom(savedNumber("zoom",5.0,1.0,19.0));
        map.getController().setCenter(new GeoPoint(savedNumber("latitude",35.0,-85.0511,85.0511),
            savedNumber("longitude",105.0,-180.0,180.0)));
        map.addMapListener(new MapListener() {
            @Override public boolean onScroll(ScrollEvent e){readCenter();return false;}
            @Override public boolean onZoom(ZoomEvent e){readCenter();return false;}
        });
        map.post(this::readCenter);
    }
    private double savedNumber(String key,double fallback,double min,double max){
        double v=Double.longBitsToDouble(mapState.getLong(key,Double.doubleToLongBits(fallback)));
        return Double.isFinite(v)&&v>=min&&v<=max?v:fallback;
    }
    private void saveViewport(){
        if(map==null)return;
        readCenter();
        mapState.edit().putLong("latitude",Double.doubleToLongBits(selectedLat))
            .putLong("longitude",Double.doubleToLongBits(selectedLon))
            .putLong("zoom",Double.doubleToLongBits(map.getZoomLevelDouble())).apply();
    }
    private void button(LinearLayout row,String text,android.view.View.OnClickListener listener){
        Button b=new Button(this);b.setText(text);b.setOnClickListener(listener);
        row.addView(b,new LinearLayout.LayoutParams(0,-2,1));
    }
    private void readCenter(){
        selectedLat=map.getMapCenter().getLatitude();
        double lon=map.getMapCenter().getLongitude();
        selectedLon=((lon+180)%360+360)%360-180;
        coordinates.setText(String.format(Locale.US,"WGS-84  %s %.6f°   %s %.6f°",
            selectedLat<0?"S":"N",Math.abs(selectedLat),selectedLon<0?"W":"E",Math.abs(selectedLon)));
    }
    // Store only explicitly selected test points; diagnostic fixes are never persisted.
    private JSONArray places(String key){
        try{return new JSONArray(mapState.getString(key,"[]"));}
        catch(org.json.JSONException e){return new JSONArray();}
    }
    private String pointLabel(double la,double lo){
        return String.format(Locale.US,"%.6f, %.6f",la,lo);
    }
    private void rememberPlace(String key,double la,double lo,String name){
        try{
            JSONObject item=new JSONObject();
            item.put("lat",la);item.put("lon",lo);item.put("name",name);item.put("time",System.currentTimeMillis());
            JSONArray old=places(key),next=new JSONArray();next.put(item);
            for(int i=0;i<old.length()&&next.length()<100;i++){
                JSONObject p=old.optJSONObject(i);if(p==null)continue;
                if(Math.abs(p.optDouble("lat")-la)<0.000001&&Math.abs(p.optDouble("lon")-lo)<0.000001)continue;
                next.put(p);
            }
            mapState.edit().putString(key,next.toString()).apply();
        }catch(org.json.JSONException e){Toast.makeText(this,"保存失败",Toast.LENGTH_SHORT).show();}
    }
    private void favoritePoint(){
        readCenter();
        final double la=selectedLat,lo=selectedLon;
        EditText input=new EditText(this);input.setSingleLine(true);input.setHint(pointLabel(la,lo));
        new AlertDialog.Builder(this).setTitle("收藏选点").setView(input)
            .setNegativeButton("取消",null).setPositiveButton("保存",(d,w)->{
                rememberPlace("favorites",la,lo,input.getText().toString().trim());
                Toast.makeText(this,"已收藏",Toast.LENGTH_SHORT).show();
            }).show();
    }
    private void showPlaces(String key,String title){
        JSONArray items=places(key);
        if(items.length()==0){new AlertDialog.Builder(this).setTitle(title).setMessage("暂无记录").setPositiveButton("关闭",null).show();return;}
        String[] names=new String[items.length()];
        for(int i=0;i<names.length;i++){
            JSONObject p=items.optJSONObject(i);
            if(p==null){names[i]="无效记录";continue;}
            String n=p.optString("name");
            names[i]=(n.isEmpty()?"":n+"\n")+pointLabel(p.optDouble("lat"),p.optDouble("lon"))+
                ("history".equals(key)?"\n"+DateFormat.getDateTimeInstance().format(new Date(p.optLong("time"))):"");
        }
        new AlertDialog.Builder(this).setTitle(title).setItems(names,(d,i)->{
            JSONObject p=items.optJSONObject(i);if(p==null)return;
            new AlertDialog.Builder(this).setTitle(names[i]).setItems(new String[]{"在地图中查看","删除此条"},(dd,action)->{
                if(action==0){
                    double la=p.optDouble("lat"),lo=p.optDouble("lon");
                    if(Double.isFinite(la)&&Double.isFinite(lo)&&Math.abs(la)<=85.0511&&Math.abs(lo)<=180){
                        map.getController().setZoom(16.0);map.getController().setCenter(new GeoPoint(la,lo));readCenter();saveViewport();
                    }
                }else{
                    JSONArray next=new JSONArray();for(int j=0;j<items.length();j++)if(j!=i)next.put(items.opt(j));
                    mapState.edit().putString(key,next.toString()).apply();showPlaces(key,title);
                }
            }).show();
        }).setNegativeButton("关闭",null).setNeutralButton("清空",(d,w)->new AlertDialog.Builder(this)
            .setTitle("清空"+title+"？").setNegativeButton("取消",null).setPositiveButton("清空",(dd,ww)->mapState.edit().remove(key).apply()).show()).show();
    }
    private void searchPlace(){
        if(searching){Toast.makeText(this,"正在搜索",Toast.LENGTH_SHORT).show();return;}
        if(!Geocoder.isPresent()){
            new AlertDialog.Builder(this).setTitle("地址搜索不可用").setMessage("本机没有地理编码服务，请使用手动坐标或地图选点。").setPositiveButton("关闭",null).show();return;
        }
        EditText field=new EditText(this);field.setSingleLine(true);field.setHint("城市、道路、公共地点");
        new AlertDialog.Builder(this).setTitle("搜索地点").setMessage("主动提交的关键词将交由系统地理编码服务处理。")
            .setView(field).setNegativeButton("取消",null).setPositiveButton("搜索",(d,w)->{
                String query=field.getText().toString().trim();
                if(query.isEmpty())return;
                searching=true;
                Toast.makeText(this,"正在搜索地点",Toast.LENGTH_SHORT).show();
                searchExecutor.execute(()->{
                    List<Address> results=null;String error=null;
                    try{results=new Geocoder(getApplicationContext(),Locale.SIMPLIFIED_CHINESE).getFromLocationName(query,10);}
                    catch(Exception e){error="搜索服务不可用，请检查网络或使用手动坐标";}
                    final List<Address> found=results;final String failure=error;
                    runOnUiThread(()->{
                        searching=false;
                        if(isFinishing()||isDestroyed())return;
                        showSearchResults(found,failure);
                    });
                });
            }).show();
    }
    private void showSearchResults(List<Address> found,String error){
        ArrayList<Address> valid=new ArrayList<>();
        ArrayList<String> labels=new ArrayList<>();
        if(found!=null)for(Address a:found){
            if(a==null||!a.hasLatitude()||!a.hasLongitude())continue;
            double la=a.getLatitude(),lo=a.getLongitude();
            if(!Double.isFinite(la)||!Double.isFinite(lo)||Math.abs(la)>85.0511||Math.abs(lo)>180)continue;
            String name=a.getAddressLine(0);if(name==null)name=a.getFeatureName();
            valid.add(a);labels.add((name==null?"搜索结果":name)+"\n"+pointLabel(la,lo));
        }
        if(valid.isEmpty()){
            new AlertDialog.Builder(this).setTitle("未找到地点").setMessage(error==null?"系统服务没有返回匹配结果，可尝试更完整的地址。":error).setPositiveButton("关闭",null).show();return;
        }
        new AlertDialog.Builder(this).setTitle("搜索结果").setItems(labels.toArray(new String[0]),(d,i)->{
            Address a=valid.get(i);
            map.getController().setZoom(16.0);map.getController().setCenter(new GeoPoint(a.getLatitude(),a.getLongitude()));
            readCenter();saveViewport();
        }).setNegativeButton("取消",null).show();
    }
    private void editPoint(){
        LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);
        EditText latitude=new EditText(this),longitude=new EditText(this);
        int flags=InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL|InputType.TYPE_NUMBER_FLAG_SIGNED;
        latitude.setInputType(flags);longitude.setInputType(flags);
        latitude.setHint("纬度 N 正 / S 负");longitude.setHint("经度 E 正 / W 负");
        latitude.setText(String.format(Locale.US,"%.6f",selectedLat));
        longitude.setText(String.format(Locale.US,"%.6f",selectedLon));
        box.addView(latitude);box.addView(longitude);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("测试坐标").setView(box)
            .setNegativeButton("取消",null).setPositiveButton("确认",null).create();
        dialog.setOnShowListener(x->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            try{
                double la=Double.parseDouble(latitude.getText().toString());
                double lo=Double.parseDouble(longitude.getText().toString());
                if(!Double.isFinite(la)||!Double.isFinite(lo)||Math.abs(la)>85.0511||Math.abs(lo)>180)
                    throw new IllegalArgumentException();
                map.getController().setCenter(new GeoPoint(la,lo));readCenter();dialog.dismiss();
            }catch(IllegalArgumentException e){latitude.setError("纬度 ±85.0511，经度 ±180");}
        }));
        dialog.show();
    }
    private boolean hasPreciseLocation(){
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
    }

    private void enableReadback(){
        if(!hasPreciseLocation()){
            new AlertDialog.Builder(this).setTitle("系统 GPS 回读")
                .setMessage("仅在本页测试时回读系统 GPS。需要允许精确位置；只显示带模拟标记的本次测试坐标，不保存或上传回读结果。")
                .setNegativeButton("取消",null).setPositiveButton("继续",(dialog,which)->
                    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},READBACK_PERMISSION))
                .show();
            return;
        }
        readbackRequested=true;
        refreshReadback();
    }

    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){
        super.onRequestPermissionsResult(requestCode,permissions,results);
        if(requestCode!=READBACK_PERMISSION)return;
        readbackRequested=hasPreciseLocation();
        if(readbackRequested)refreshReadback();
        else readback.setText("系统回读：未获精确位置权限，仍可发出测试");
    }

    @SuppressWarnings("deprecation")
    private void refreshReadback(){
        if(!readbackRequested)return;
        if(!active){readback.setText("系统回读：尚未开始测试");return;}
        if(!hasPreciseLocation()){readback.setText("系统回读：精确位置权限已关闭");return;}
        try{
            Location observed=manager.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            if(observed==null){readback.setText("系统 GPS：暂无回传");return;}
            boolean mock=Build.VERSION.SDK_INT>=31?observed.isMock():observed.isFromMockProvider();
            long freshnessCutoff=Math.max(testStartNanos,SystemClock.elapsedRealtimeNanos()-5_000_000_000L);
            switch(LocationReadback.classify(mock,observed.getElapsedRealtimeNanos(),freshnessCutoff,
                observed.getLatitude(),observed.getLongitude(),testLat,testLon)){
                case NOT_MOCK:
                    readback.setText("系统 GPS：返回的不是模拟位置");break;
                case STALE:
                    readback.setText("系统 GPS：仅有旧缓存，未确认本次测试");break;
                case DIFFERENT:
                    readback.setText("系统 GPS：收到模拟位置，但与本次坐标不同");break;
                case MATCH:
                    readback.setText(String.format(Locale.US,"系统 GPS 已回传 · 模拟\n%.6f, %.6f · %s",
                        observed.getLatitude(),observed.getLongitude(),clock.format(new Date(observed.getTime()))));break;
            }
        }catch(RuntimeException error){readback.setText("系统 GPS：无法回读，不代表发送失败");}
    }

    private void startTest(){
        readCenter();
        if(!Double.isFinite(selectedLat)||!Double.isFinite(selectedLon)||Math.abs(selectedLat)>90||Math.abs(selectedLon)>180){
            status.setText("坐标无效");return;
        }
        testLat=selectedLat;testLon=selectedLon;
        try{
            if(!ownsProvider){
                manager.addTestProvider(LocationManager.GPS_PROVIDER,false,false,false,false,true,false,false,Criteria.POWER_LOW,Criteria.ACCURACY_FINE);
                ownsProvider=true;
                manager.setTestProviderEnabled(LocationManager.GPS_PROVIDER,true);
            }
            testStartNanos=SystemClock.elapsedRealtimeNanos();
            active=true;
            handler.removeCallbacks(tick);
            status.setText(String.format(Locale.US,"测试中（模拟标记保留）：%.6f, %.6f",testLat,testLon));
            tick.run();
            if(active)rememberPlace("history",selectedLat,selectedLon,"");
        }catch(RuntimeException e){stopTest("无法启动：请选择 Game 为模拟位置应用");}
    }
    private void stopTest(String message){
        active=false;handler.removeCallbacks(tick);
        if(readbackRequested)readback.setText("系统回读：测试已停止");
        if(ownsProvider){
            try{manager.removeTestProvider(LocationManager.GPS_PROVIDER);ownsProvider=false;}
            catch(RuntimeException e){status.setText("停止失败：请在系统设置取消模拟位置授权");return;}
        }
        status.setText(message);
    }
    @Override protected void onResume(){super.onResume();map.onResume();}
    @Override protected void onPause(){saveViewport();stopTest("已停止测试");map.onPause();super.onPause();}
    @Override protected void onDestroy(){searchExecutor.shutdownNow();if(ownsProvider)stopTest("已停止测试");map.onDetach();super.onDestroy();}
}
