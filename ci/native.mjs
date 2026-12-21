// Pasang modul siaran RTMP ke proyek android hasil `cap add`
import fs from 'node:fs';
const edit = (f, a, b) => { const s = fs.readFileSync(f, 'utf8'); if (!s.match(a)) throw new Error(`pola tidak ada di ${f}`); fs.writeFileSync(f, s.replace(a, b)); };
const app = 'android/app', java = `${app}/src/main/java/com/cubetown/live`, mf = `${app}/src/main/AndroidManifest.xml`;
for (const f of fs.readdirSync('native')) fs.copyFileSync(`native/${f}`, `${java}/${f}`);
edit('android/build.gradle', /allprojects\s*\{\s*repositories\s*\{/, "$&\n        maven { url 'https://jitpack.io' }");
edit(`${app}/build.gradle`, /^dependencies\s*\{/m, "$&\n    implementation 'com.github.pedroSG94.RootEncoder:library:2.4.7'");
const perms = ['INTERNET', 'RECORD_AUDIO', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PROJECTION', 'FOREGROUND_SERVICE_MICROPHONE', 'POST_NOTIFICATIONS'];
const have = fs.readFileSync(mf, 'utf8');
edit(mf, '</manifest>', perms.filter((p) => !have.includes(`.${p}"`)).map((p) => `    <uses-permission android:name="android.permission.${p}" />\n`).join('') + '</manifest>');
edit(mf, '</application>', '    <service android:name=".LiveService" android:exported="false" android:foregroundServiceType="mediaProjection|microphone" />\n    </application>');
