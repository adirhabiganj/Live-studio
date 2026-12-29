# Windows (.exe) ও Android (.apk) ইনস্টলার তৈরির নির্দেশিকা

এই ক্লাউড Linux স্যান্ডবক্সে **Java/JDK, Android SDK, Gradle, Wine, NSIS** এবং **GitHub CLI / Account Access** নেই। তাই এই কনটেইনারের ভেতর থেকে সরাসরি আসল `.exe` বা `.apk` ফাইল Compile করা কিংবা আপনার হয়ে কোনো Cloud Build Service-এ Push করা সম্ভব নয়। **কোনো Dummy বা ভুয়া `.exe`/`.apk` ফাইল বা ভুয়া Download Link তৈরি করা হয়নি।**

## সরাসরি আসল `.exe` ও `.apk` Download Link পাওয়ার সবচেয়ে সহজ উপায় (GitHub Actions)
1. চ্যাটে দেখানো **GitHub** বাটনে ক্লিক করে এই প্রজেক্টটি আপনার একটি GitHub Repository-তে Push করুন।
2. Push করার সাথে সাথেই `.github/workflows/build-installers.yml` স্বয়ংক্রিয়ভাবে ক্লাউডে দুটি আসল ইনস্টলার Build করবে:
   - `windows-latest` সার্ভারে **Electron NSIS** দিয়ে: **`Windows-Live-Studio-Setup.exe`**
   - `ubuntu-latest` সার্ভারে **Android SDK 35 + Gradle** দিয়ে: **`Windows-Live-Studio-Camera.apk`**
3. Build শেষ হলে (প্রায় ৩–৫ মিনিট) আপনার GitHub Repository-এর **Releases → latest** পেজে সরাসরি Download Link পেয়ে যাবেন:
   - `https://github.com/<আপনার-ইউজারনেম>/<রেপো-নাম>/releases/latest/download/Windows-Live-Studio-Setup.exe`
   - `https://github.com/<আপনার-ইউজারনেম>/<রেপো-নাম>/releases/latest/download/Windows-Live-Studio-Camera.apk`

> **গুরুত্বপূর্ণ:** `.exe` ও `.apk` ফাইল দুটি ইনস্টল করার পর সব ফিচার (ক্যামেরা, মাইক, স্ক্রিন শেয়ার, WebRTC রিমোট পেয়ারিং, সিন, মাল্টিভিউ, গ্রাফিক্স, অডিও মিক্সার, রেকর্ডিং) ঠিকভাবে কাজ করার জন্য আগে অ্যাপটি **Publish** করে নিন যাতে লাইভ সার্ভার URL চালু থাকে।

## নিজের কম্পিউটার থেকে সরাসরি Root Directory-তে Build করতে চাইলে
- **Windows `.exe`:** Node.js LTS ইনস্টল রেখে `build-windows-exe.bat` চালান → Root Directory-তে `Windows-Live-Studio-Setup.exe` তৈরি হবে।
- **Android `.apk`:** JDK 17 + Android SDK + Gradle ইনস্টল রেখে `build-android-apk.bat` বা `./build-android-apk.sh` চালান → Root Directory-তে `Windows-Live-Studio-Camera.apk` তৈরি হবে।
