export interface FaqItem {
  qMs: string;
  qEn: string;
  aMs: string;
  aEn: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    qMs: "Bagaimanakah cara membuat pembelian di Bylianiesa?",
    qEn: "How do I purchase products on Bylianiesa?",
    aMs: "Semua pembelian rasmi dibuat terus melalui laman web Bylianiesa. Pilih produk daripada katalog, tetapkan variasi atau pilihan custom yang tersedia, masukkan ke dalam troli, dan lengkapkan pembayaran melalui Bayarcash.",
    aEn: "All official purchases are made directly through the Bylianiesa website. Choose products from the catalog, select available variants or custom options, add them to your bag, and complete payment through Bayarcash.",
  },
  {
    qMs: "Apakah kaedah pembayaran dalam talian yang disokong di laman web?",
    qEn: "Which online payment methods are supported on the website?",
    aMs: "Semua pembayaran checkout laman web diproses melalui gerbang rasmi Bayarcash. Saluran yang dipaparkan pada halaman checkout (seperti FPX Perbankan Peribadi, DuitNow Online Banking / E-Dompet, atau DuitNow QR) bergantung kepada saluran yang diaktifkan pada akaun peniaga Bayarcash.",
    aEn: "All website checkout payments are processed through Bayarcash. The channels shown at checkout (such as FPX Personal Banking, DuitNow Online Banking / Wallets, or DuitNow QR) reflect only the channels actively enabled on Bylianiesa's merchant account.",
  },
  {
    qMs: "Bagaimanakah kadar penghantaran Malaysia dikira?",
    qEn: "How are Malaysian shipping fees calculated?",
    aMs: "Kadar penghantaran dikira secara automatik berdasarkan negeri dan poskod 5 digit anda (Semenanjung Malaysia serta Sabah & Sarawak) di dalam troli dan halaman checkout mengikut sebut harga EasyParcel atau tetapan zon pos aktif.",
    aEn: "Shipping rates are calculated automatically from your Malaysian state and 5-digit postcode (Peninsular Malaysia and Sabah & Sarawak) in your bag and at checkout using EasyParcel quotations or active store shipping zones.",
  },
  {
    qMs: "Bagaimana saya boleh menjejak pesanan selepas membuat pembayaran?",
    qEn: "How do I track my order after completing payment?",
    aMs: "Gunakan halaman Jejak Pesanan (/track-order) dengan memasukkan Nombor Pesanan bersama alamat emel atau nombor telefon yang digunakan semasa checkout. Jika anda mendaftar akaun pelanggan, semua sejarah pesanan juga tersedia di halaman Akaun.",
    aEn: "Visit the Track Order page (/track-order) and enter your Order Number together with the email or phone number used at checkout. If you create a customer account, your complete order history is also available under My Account.",
  },
  {
    qMs: "Adakah saya wajib mendaftar akaun untuk membuat pembelian?",
    qEn: "Do I need to create an account to place an order?",
    aMs: "Tidak wajib. Anda boleh menggunakan pembelian tetamu (guest checkout) pada bila-bila masa. Akaun pelanggan adalah pilihan untuk menyimpan buku alamat dan melihat sejarah pesanan dengan lebih pantas.",
    aEn: "No. Guest checkout is always available. Creating a customer account is optional and helps you save Malaysian shipping addresses and view order history in one place.",
  },
  {
    qMs: "Apakah kegunaan saluran WhatsApp Bylianiesa?",
    qEn: "What is Bylianiesa's WhatsApp channel used for?",
    aMs: "Saluran WhatsApp Bylianiesa adalah khas untuk khidmat pelanggan sahaja, termasuk pertanyaan produk, bantuan pesanan, pertanyaan penghantaran, aduan, dan sokongan selepas jualan. Semua transaksi pembelian dan pembayaran hanya dilakukan di laman web rasmi Bylianiesa.",
    aEn: "Bylianiesa's WhatsApp channel is strictly for customer service, including product enquiries, order assistance, shipping questions, complaints, and after-sales support. All purchases and payments are processed exclusively on the Bylianiesa website.",
  },
];
