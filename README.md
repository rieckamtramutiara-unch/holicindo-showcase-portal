# Holicindo Showcase Portal

Project demo sederhana untuk technical recruitment test: portal B2B unit showcase dengan isolasi data klien, halaman unit mobile-first, service request, SEO teknis, dan optimasi gambar.

## Stack

- Node.js 24
- Native HTTP server
- Native SQLite `node:sqlite`
- Server-rendered HTML
- CSS ringan tanpa framework

## Cara Menjalankan

```bash
npm start
```

Buka:

```text
http://localhost:3000
```

Database SQLite otomatis dibuat di `data/portal.sqlite` saat server pertama kali berjalan.

## Akun Demo

```text
Admin:
admin@example.com
password123

Klien A:
manager_coffee@example.com
password123

Klien B:
manager_chocolate@example.com
password123
```

## Data Demo

```text
Global Coffee Chain:
- HC-2026-001
- HC-2026-002

Luxury Chocolatier:
- HC-2026-003
```

## Flow

1. Admin login dan bisa melihat semua unit.
2. `manager_coffee` login dan hanya melihat unit milik Global Coffee Chain.
3. `manager_chocolate` login dan hanya melihat unit milik Luxury Chocolatier.
4. Halaman detail unit tersedia di `/unit/{serial_number}`, contoh `/unit/hc-2026-001`.
5. Form Request Service otomatis membawa nomor seri unit.
6. Jika manager mencoba membuka URL unit klien lain secara manual, server mengembalikan `403 Forbidden`.

## Isolasi Data

Setiap user manager memiliki `client_id`, dan setiap showcase juga memiliki `client_id`. Query dashboard untuk manager selalu difilter berdasarkan `user.client_id`, sedangkan halaman detail unit menjalankan pemeriksaan akses sebelum render. Jika user bukan admin dan `user.client_id` berbeda dari `showcase.client_id`, server menjalankan response `403 Forbidden`, sehingga akses manual melalui URL tetap diblokir.

## SEO Teknis

Setiap halaman unit memiliki:

- URL bersih: `/unit/hc-2026-001`
- Meta title unik
- Meta description unik
- JSON-LD schema tipe `Product`

## Performa

- Tidak memakai framework frontend berat.
- CSS kecil dan statis.
- Gambar produk menggunakan format `.webp`.
- Gambar memakai atribut `loading="lazy"`.
- Static asset diberi cache header panjang.
