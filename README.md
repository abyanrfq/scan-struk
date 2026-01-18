# 📱 SmartMoney - Aplikasi Pencatat Struk Belanja

Aplikasi mobile untuk memindai dan mencatat struk belanja secara otomatis menggunakan OCR (Optical Character Recognition).

## ✨ Fitur Utama

- 📸 **Pemindaian Struk** - Ambil foto struk belanja dan ekstrak informasi secara otomatis
- 🔍 **OCR Cerdas** - Pengenalan teks otomatis dari gambar struk
- 💰 **Tracking Pengeluaran** - Catat dan pantau semua pengeluaran Anda
- 📊 **Analitik** - Visualisasi data pengeluaran dengan chart dan statistik
- 🏪 **Kategori** - Organisir pengeluaran berdasarkan kategori
- 🔐 **Autentikasi** - Login aman dengan Firebase

## 🚀 Memulai

### Prasyarat

- Node.js (v16 atau lebih baru)
- npm atau yarn
- Expo Go (untuk testing di mobile)

### Instalasi

1. Clone repository

   ```bash
   git clone https://github.com/abyanrfq/scan-struk.git
   cd scan-struk
   ```

2. Install dependencies

   ```bash
   npm install
   ```

3. Jalankan aplikasi

   ```bash
   npx expo start --tunnel
   ```

4. Buka di Expo Go

   - **Android**: Scan QR code dengan Expo Go
   - **iOS**: Buka dengan Camera app, scan QR code

## 📁 Struktur Project

```
smartmoney/
├── app/                    # Pages dan routing
│   ├── (auth)/            # Authentication screens
│   ├── (tabs)/            # Tab navigation
│   └── index.tsx          # Home screen
├── components/            # Reusable components
├── lib/                   # Business logic
│   ├── auth.ts           # Firebase authentication
│   ├── database.ts       # Firestore operations
│   ├── ocr.ts            # OCR processing
│   └── firebase.ts       # Firebase configuration
├── hooks/                 # Custom React hooks
├── constants/             # App constants
└── utils/                 # Utility functions
```

## 🛠️ Tech Stack

- **Framework**: React Native + Expo
- **Language**: TypeScript
- **Backend**: Firebase (Auth + Firestore)
- **OCR**: OCR.space API + Vision Camera
- **UI**: React Native Paper + Expo Components

## 📋 Perintah Penting

```bash
# Jalankan dengan tunnel mode
npm start -- --tunnel

# Jalankan di Android emulator
npm run android

# Jalankan di iOS simulator
npm run ios

# Jalankan di web
npm run web

# Lint kode
npm run lint

# Reset project
npm run reset-project
```

## 🔧 Konfigurasi

### Firebase Setup

1. Buat project di [Firebase Console](https://console.firebase.google.com)
2. Copy credentials ke file `.env.local` atau update `lib/firebase.ts`
3. Enable Firestore Database
4. Enable Authentication (Email/Password)

### OCR Configuration

App menggunakan OCR.space API (free tier). Untuk unlimited usage, dapatkan API key di [OCR.space](https://ocr.space/ocrapi).

## 🐛 Troubleshooting

### Aplikasi tidak terbuka di Expo Go

```bash
# Clear cache dan restart
rm -r node_modules
npm install
npm start -- --tunnel
```

### Error Firebase

- Pastikan Firestore Rules sudah dikonfigurasi
- Check Firebase Console untuk error logs

### Issue OCR

- Pastikan koneksi internet stabil
- Photo harus jelas dan readable

## 📖 Dokumentasi Lebih Lanjut

- [Expo Documentation](https://docs.expo.dev/)
- [React Native Documentation](https://reactnative.dev/)
- [Firebase Documentation](https://firebase.google.com/docs)

## 👨‍💻 Kontribusi

Kami welcome contributions! Silakan:

1. Fork repository
2. Buat branch fitur (`git checkout -b feature/AmazingFeature`)
3. Commit changes (`git commit -m 'Add some AmazingFeature'`)
4. Push ke branch (`git push origin feature/AmazingFeature`)
5. Open Pull Request

## 📄 Lisensi

Project ini open source dan tersedia di bawah MIT License.

## 📞 Kontak

- GitHub: [abyanrfq](https://github.com/abyanrfq)
- Repository: [scan-struk](https://github.com/abyanrfq/scan-struk)

---

**Happy Coding! 🎉**
