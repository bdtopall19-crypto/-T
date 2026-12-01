# মোরশেদ পরানপুর ভিডিও — Android APK build

এই প্যাকেজটি আগের ওয়েব অ্যাপকে Capacitor দিয়ে Android অ্যাপে প্যাকেজ করার প্রস্তুতি।

## APK বানাতে Android Studio লাগবে না (GitHub Actions দিয়ে)

1. ZIP Extract করুন।
2. GitHub-এ নতুন repository তৈরি করুন, নাম দিন `morshed-paranpur-video-android`।
3. এই ZIP-এর ভেতরের সব ফাইল ও `.github` ফোল্ডারসহ repository-তে upload/commit করুন।
4. `public/firebase-config.js` খুলে আপনার Firebase Web App config-এর placeholder-গুলো বদলান। Firebase config আগে থেকেই সঠিকভাবে বসানো থাকলে আবার বদলাবেন না।
5. GitHub repository-র **Actions** ট্যাব খুলুন।
6. বাম পাশ থেকে **Build Android APK** workflow নির্বাচন করুন।
7. **Run workflow** চাপুন এবং সবুজ check সম্পূর্ণ হওয়া পর্যন্ত অপেক্ষা করুন।
8. সফল হলে ওই run-এর নিচে **Artifacts** থেকে `morshed-paranpur-video-debug-apk` ডাউনলোড করুন।
9. ZIP extract করলে `app-debug.apk` পাবেন। নিজের Android ফোনে ইনস্টল করে পরীক্ষা করুন।

## গুরুত্বপূর্ণ
- এটি প্রথমে debug APK বানায়; Play Store-এ প্রকাশের জন্য আলাদা signed release build দরকার।
- Firebase Console-এ Authentication Email/Password, Firestore ও Storage চালু এবং Security Rules publish থাকতে হবে।
- Firebase Authentication > Settings > Authorized domains-এ প্রয়োজনে আপনার hosting domain যোগ করুন।
- APK ইনস্টল করতে Android-এ browser/file manager থেকে install permission দিতে হতে পারে।
- APK build সফল হওয়া মানেই Firebase/ভিডিও upload/Chat/coin system সব production-ready—এমন নয়। কয়েন পুরস্কার server-side যাচাই ও moderation আলাদাভাবে সম্পূর্ণ করতে হবে।
- এই workflow প্রথমবার Android project তৈরি করে; পরের build-এ Android project repository-তে রেখে workflow-টি update করা ভালো।
